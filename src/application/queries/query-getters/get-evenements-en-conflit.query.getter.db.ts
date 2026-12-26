import { Injectable, Logger } from '@nestjs/common'
import { DateTime } from 'luxon'
import { Op } from 'sequelize'
import { isFailure, Result } from 'src/building-blocks/types/result'
import { Authentification } from 'src/domain/authentification'
import { SessionMilo } from 'src/domain/milo/session.milo'
import {
  mapCodeLabelTypeRendezVous,
  RendezVous
} from 'src/domain/rendez-vous/rendez-vous'
import { SessionParDossierJeuneDto } from 'src/infrastructure/clients/dto/milo.dto'
import { MiloClient } from 'src/infrastructure/clients/milo/milo-client'
import { JeuneSqlModel } from 'src/infrastructure/sequelize/models/jeune.sql-model'
import { RendezVousJeuneAssociationSqlModel } from 'src/infrastructure/sequelize/models/rendez-vous-jeune-association.sql-model'
import { RendezVousSqlModel } from 'src/infrastructure/sequelize/models/rendez-vous.sql-model'
import { StructureMiloSqlModel } from 'src/infrastructure/sequelize/models/structure-milo.sql-model'
import { DateService } from 'src/utils/date-service'
import { buildError } from 'src/utils/logger.module'
import { mapSessionJeuneDtoToQueryModel } from '../query-mappers/milo.mappers'
import {
  EvenementEnConflitQueryModel,
  TypeEvenementEnConflit
} from '../query-models/evenement-en-conflit.query-model'

export interface RechercheEvenementsEnConflit {
  idsJeunes: string[]
  debut: DateTime
  idEvenementExclu?: string
  typeUtilisateur: Authentification.JeuneOuConseiller
  tokenMilo: string
}

/**
 * Règle métier : un jeune est en conflit s'il a déjà, à la même heure de
 * début, un rendez-vous, une animation collective ou une session i-milo à
 * laquelle il est inscrit. Ne renvoie que les jeunes en conflit.
 * Une indisponibilité d'i-milo ne bloque pas : seuls les rendez-vous sont
 * alors vérifiés.
 */
@Injectable()
export class GetEvenementsEnConflitQueryGetter {
  private readonly logger = new Logger('GetEvenementsEnConflitQueryGetter')

  constructor(
    private readonly miloClient: MiloClient,
    private readonly dateService: DateService
  ) {}

  async handle(
    recherche: RechercheEvenementsEnConflit
  ): Promise<Map<string, EvenementEnConflitQueryModel[]>> {
    const conflits = new Map<string, EvenementEnConflitQueryModel[]>()
    if (!recherche.idsJeunes.length) return conflits

    const [rendezVous, sessions] = await Promise.all([
      this.recupererRendezVousEnConflit(recherche),
      this.recupererSessionsEnConflit(recherche)
    ])

    for (const { idJeune, evenement } of [...rendezVous, ...sessions]) {
      conflits.set(idJeune, [...(conflits.get(idJeune) ?? []), evenement])
    }
    return conflits
  }

  private async recupererRendezVousEnConflit({
    idsJeunes,
    debut,
    idEvenementExclu
  }: RechercheEvenementsEnConflit): Promise<EvenementDuJeune[]> {
    const associations = await RendezVousJeuneAssociationSqlModel.findAll({
      where: { idJeune: idsJeunes },
      attributes: ['idJeune', 'idRendezVous']
    })
    const idsRendezVous = associations
      .map(({ idRendezVous }) => idRendezVous)
      .filter(idRendezVous => idRendezVous !== idEvenementExclu)
    if (!idsRendezVous.length) return []

    const debutALaMinute = debut.toUTC().startOf('minute')
    const rendezVousSql = await RendezVousSqlModel.findAll({
      where: {
        id: idsRendezVous,
        annule: { [Op.not]: true },
        date: {
          [Op.gte]: debutALaMinute.toJSDate(),
          [Op.lt]: debutALaMinute.plus({ minutes: 1 }).toJSDate()
        }
      }
    })

    return associations.flatMap(({ idJeune, idRendezVous }) => {
      const rendezVous = rendezVousSql.find(({ id }) => id === idRendezVous)
      if (!rendezVous) return []
      const debutRendezVous = DateTime.fromJSDate(rendezVous.date).toUTC()
      return [
        {
          idJeune,
          evenement: {
            id: rendezVous.id,
            titre:
              rendezVous.titre || mapCodeLabelTypeRendezVous[rendezVous.type],
            type: RendezVous.estUnTypeAnimationCollective(rendezVous.type)
              ? TypeEvenementEnConflit.ANIMATION_COLLECTIVE
              : TypeEvenementEnConflit.RENDEZ_VOUS,
            dateHeureDebut: debutRendezVous.toISO(),
            dateHeureFin: debutRendezVous
              .plus({ minutes: rendezVous.duree ?? 0 })
              .toISO()
          }
        }
      ]
    })
  }

  private async recupererSessionsEnConflit(
    recherche: RechercheEvenementsEnConflit
  ): Promise<EvenementDuJeune[]> {
    const jeunesMilo = await JeuneSqlModel.findAll({
      where: { id: recherche.idsJeunes, idPartenaire: { [Op.ne]: null } },
      include: [{ model: StructureMiloSqlModel, required: true }]
    })

    const sessionsParJeune = await Promise.all(
      jeunesMilo.map(jeune => this.recupererSessionsDuJeune(jeune, recherche))
    )
    return sessionsParJeune.flat()
  }

  private async recupererSessionsDuJeune(
    jeune: JeuneSqlModel,
    {
      debut,
      idEvenementExclu,
      typeUtilisateur,
      tokenMilo
    }: RechercheEvenementsEnConflit
  ): Promise<EvenementDuJeune[]> {
    const idDossier = jeune.idPartenaire!
    const timezone = jeune.structureMilo!.timezone
    // i-milo filtre au jour, dans le fuseau de la structure du jeune
    const jour = debut.setZone(timezone)

    let result: Result<SessionParDossierJeuneDto[]>
    try {
      result =
        typeUtilisateur === Authentification.Type.JEUNE
          ? await this.miloClient.getSessionsParDossierJeune(
              tokenMilo,
              idDossier,
              { debut: jour, fin: jour }
            )
          : await this.miloClient.getSessionsParDossierJeunePourConseiller(
              tokenMilo,
              idDossier,
              { debut: jour, fin: jour }
            )
    } catch (e) {
      this.logger.warn(
        buildError(
          `Sessions i-milo du jeune ${jeune.id} indisponibles pour la détection de conflits`,
          e
        )
      )
      return []
    }
    if (isFailure(result)) {
      this.logger.warn(
        `Sessions i-milo du jeune ${jeune.id} indisponibles pour la détection de conflits : ${result.error.message}`
      )
      return []
    }

    const maintenant = this.dateService.now()
    return result.data
      .map(dto =>
        mapSessionJeuneDtoToQueryModel(dto, idDossier, timezone, maintenant)
      )
      .filter(
        session =>
          session.id !== idEvenementExclu &&
          SessionMilo.Inscription.estInscrit(session.inscription) &&
          ontLaMemeHeureDeDebut(DateTime.fromISO(session.dateHeureDebut), debut)
      )
      .map(session => ({
        idJeune: jeune.id,
        evenement: {
          id: session.id,
          titre: session.nomSession,
          type: TypeEvenementEnConflit.SESSION_MILO,
          dateHeureDebut: session.dateHeureDebut,
          dateHeureFin: session.dateHeureFin
        }
      }))
  }
}

interface EvenementDuJeune {
  idJeune: string
  evenement: EvenementEnConflitQueryModel
}

function ontLaMemeHeureDeDebut(debut1: DateTime, debut2: DateTime): boolean {
  return (
    debut1.toUTC().startOf('minute').toMillis() ===
    debut2.toUTC().startOf('minute').toMillis()
  )
}
