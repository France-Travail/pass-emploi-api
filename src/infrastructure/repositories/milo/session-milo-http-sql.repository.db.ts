import { Inject, Injectable, Logger } from '@nestjs/common'
import * as APM from 'elastic-apm-node'
import { DateTime } from 'luxon'
import { QueryTypes, Sequelize } from 'sequelize'
import {
  emptySuccess,
  failure,
  isFailure,
  Result,
  success
} from 'src/building-blocks/types/result'
import { DroitsInsuffisants } from 'src/building-blocks/types/domain-error'
import { StructureMilo } from 'src/domain/milo/structure.milo'
import {
  InscriptionsATraiter,
  InstanceSessionMilo,
  SessionMilo,
  SessionMiloBeneficiaire
} from 'src/domain/milo/session.milo'
import {
  PlanificateurService,
  planifierRappelsInstanceSessionMilo,
  supprimerRappelsInstanceSessionMilo
} from '../../../domain/planificateur'
import {
  InscritSessionMiloDto,
  MILO_INSCRIT,
  MILO_PRESENT,
  MILO_REFUS_JEUNE,
  MILO_REFUS_TIERS,
  OffreDto,
  OffreTypeCode,
  SessionConseillerDetailDto
} from '../../clients/dto/milo.dto'
import { MiloClient } from '../../clients/milo/milo-client'
import { getAPMInstance } from '../../monitoring/apm.init'
import { JeuneSqlModel } from '../../sequelize/models/jeune.sql-model'
import { SessionMiloSqlModel } from '../../sequelize/models/session-milo.sql-model'
import { SequelizeInjectionToken } from '../../sequelize/providers'
import { DateService } from '../../../utils/date-service'
import { resoudreDateMilo } from '../../../utils/milo-date'

@Injectable()
export class SessionMiloHttpSqlRepository implements SessionMilo.Repository {
  private readonly logger: Logger
  private readonly apmService: APM.Agent

  constructor(
    private readonly miloClient: MiloClient,
    // FIXME c'est pas au repo de faire ça mais au command-handler
    private planificateurService: PlanificateurService,
    @Inject(SequelizeInjectionToken) private readonly sequelize: Sequelize
  ) {
    this.logger = new Logger('SessionMiloHttpSqlRepository')
    this.apmService = getAPMInstance()
  }

  async findInstanceSession(
    idInstance: string,
    idDossier: string,
    timezoneStructureMilo: string
  ): Promise<InstanceSessionMilo | undefined> {
    const result = await this.miloClient.getInstanceSession(
      idInstance,
      idDossier
    )
    if (isFailure(result)) {
      return undefined
    }
    return {
      id: result.data.id,
      dateHeureDebut: resoudreDateMilo(
        result.data.dateHeureDebut,
        timezoneStructureMilo
      ),
      idSession: result.data.idSession,
      idDossier: result.data.idDossier,
      statut: result.data.statut,
      nom: result.data.nom
    }
  }

  async getForBeneficiaire(
    idSession: string,
    idDossier: string,
    tokenMiloBeneficiaire: string,
    timezone: string
  ): Promise<Result<SessionMiloBeneficiaire>> {
    const [resultSession, sessionSqlModel] = await Promise.all([
      this.miloClient.getDetailSessionJeune(
        tokenMiloBeneficiaire,
        idSession,
        idDossier,
        timezone
      ),
      SessionMiloSqlModel.findByPk(idSession)
    ])
    if (isFailure(resultSession)) {
      return resultSession
    }
    const { session, sessionInstance } = resultSession.data

    const debut = resoudreDateMilo(session.dateHeureDebut, timezone).toUTC()
    const dateMaxInscription = session.dateMaxInscription
      ? DateService.dateStringToEndOfDayUtc(
          session.dateMaxInscription,
          timezone
        )
      : undefined
    const dateMaxDesinscription = SessionMilo.calculerDateMaxDesinscription(
      timezone,
      debut,
      dateMaxInscription
    )
    return success({
      id: idSession,
      nom: session.nom,
      debut,
      nbPlacesDisponibles: session.nbPlacesDisponibles ?? undefined,
      statutInscription: sessionInstance
        ? dtoToStatutInscription(sessionInstance?.statut, idSession, idDossier)
        : undefined,
      autoinscription: sessionSqlModel?.autoinscription ?? false,
      dateMaxInscription: dateMaxInscription ?? debut,
      autodesinscription: sessionSqlModel?.autodesinscription ?? false,
      dateMaxDesinscription
    })
  }

  async getForConseiller(
    idSession: string,
    structureConseiller: StructureMilo,
    tokenMiloConseiller: string
  ): Promise<Result<SessionMilo>> {
    const [resultSession, resultInscrits] = await Promise.all([
      this.miloClient.getDetailSessionConseiller(
        tokenMiloConseiller,
        idSession
      ),
      this.miloClient.getListeInscritsSession(tokenMiloConseiller, idSession)
    ])
    if (isFailure(resultSession)) {
      return resultSession
    }
    if (isFailure(resultInscrits)) {
      return resultInscrits
    }
    const sessionDto = resultSession.data
    const inscrits = resultInscrits.data

    const [idsJeunes, sessionSqlModel] = await Promise.all([
      JeuneSqlModel.findAll({
        where: {
          idPartenaire: inscrits.map(unInscrit =>
            unInscrit.idDossier.toString()
          )
        },
        attributes: ['id', 'idPartenaire']
      }),
      SessionMiloSqlModel.findByPk(idSession)
    ])

    return success(
      dtoToSessionMilo(
        sessionDto,
        sessionSqlModel ?? undefined,
        structureConseiller,
        inscrits,
        idsJeunes
      )
    )
  }

  async save(
    sessionSansInscription: Omit<SessionMilo, 'inscriptions'>,
    {
      inscriptionsAModifier,
      inscriptionsASupprimer,
      idsJeunesAInscrire
    }: InscriptionsATraiter,
    tokenMilo: string
  ): Promise<Result> {
    const idsJeunes = idsJeunesAInscrire
      .concat(inscriptionsASupprimer.map(({ idJeune }) => idJeune))
      .concat(inscriptionsAModifier.map(({ idJeune }) => idJeune))
    const idsDossier = await recupererIdsDossier(idsJeunes)

    const resultDesinscriptions =
      await this.desinscrireEtSupprimerNotifications(
        inscriptionsASupprimer,
        idsDossier,
        tokenMilo
      )
    if (isFailure(resultDesinscriptions)) return resultDesinscriptions

    const modificationsTriees = [...inscriptionsAModifier].sort(
      trierReinscriptionsEnDernier
    )
    const resultModifications =
      await this.modifierInscriptionsEtGererNotifications(
        sessionSansInscription.id,
        sessionSansInscription.debut,
        modificationsTriees,
        idsDossier,
        tokenMilo
      )
    if (isFailure(resultModifications)) return resultModifications

    const resultInscriptions = await this.inscrireEtNotifier(
      sessionSansInscription.id,
      sessionSansInscription.debut,
      idsJeunesAInscrire.map(idJeune => idsDossier.get(idJeune)!),
      tokenMilo
    )
    if (isFailure(resultInscriptions)) return resultInscriptions

    await SessionMiloSqlModel.modifierOuCreer({
      id: sessionSansInscription.id,
      estVisible: sessionSansInscription.estVisible,
      autoinscription: sessionSansInscription.autoinscription,
      autodesinscription: sessionSansInscription.autodesinscription,
      idStructureMilo: sessionSansInscription.idStructureMilo,
      dateModification:
        sessionSansInscription.dateModification?.toJSDate() ?? new Date(),
      dateCloture: sessionSansInscription.dateCloture?.toJSDate() ?? null
    })

    return emptySuccess()
  }

  async desinscrireBeneficiaire(
    idSession: string,
    idDossier: string,
    tokenMiloConseiller: string
  ): Promise<Result> {
    const resultInscrits = await this.miloClient.getListeInscritsSession(
      tokenMiloConseiller,
      idSession
    )
    if (isFailure(resultInscrits)) return resultInscrits

    const inscrit = resultInscrits.data.find(
      i => i.idDossier.toString() === idDossier
    )
    if (!inscrit) return failure(new DroitsInsuffisants())

    const idInstanceSession = inscrit.idInstanceSession.toString()

    supprimerRappelsInstanceSessionMilo(
      idInstanceSession,
      this.planificateurService,
      this.logger,
      this.apmService
    )

    return this.miloClient.modifierInscriptionJeunesSession(
      tokenMiloConseiller,
      [
        {
          idDossier,
          idInstanceSession,
          statut: MILO_REFUS_JEUNE,
          commentaire: "Desinscription en autonomie depuis l'Application du CEJ"
        }
      ]
    )
  }

  async inscrireBeneficiaire(
    session: { id: string; dateDebut: DateTime },
    idDossier: string,
    tokenMiloConseiller: string
  ): Promise<Result> {
    const resultInscription = await this.inscrireEtNotifier(
      session.id,
      session.dateDebut,
      [idDossier],
      tokenMiloConseiller
    )
    if (isFailure(resultInscription)) return resultInscription

    return emptySuccess()
  }

  async clore(
    idsSessions: string[],
    idStructureMilo: string,
    {
      dateCloture,
      dateModification
    }: { dateCloture: Date; dateModification: DateTime }
  ): Promise<{ nombreSessionsCloses: number; nombreSessionsCreees: number }> {
    const dateModificationSql = dateModification.toSQL()
    const idsSessionsUniques = Array.from(new Set(idsSessions))

    const [sessionsCloses, nombreSessionsCloses] = (await this.sequelize.query(
      `
        INSERT INTO session_milo (id, date_premiere_configuration, date_modification, date_cloture, id_structure_milo)
        VALUES :values
        ON CONFLICT (id) DO UPDATE
            SET date_modification = :dateModification, date_cloture = :dateCloture
            WHERE session_milo.date_cloture IS NULL
        RETURNING date_premiere_configuration as datepremiereconfiguration;
      `,
      {
        replacements: {
          values: idsSessionsUniques.map(id => [
            id,
            dateModificationSql,
            dateModificationSql,
            dateCloture,
            idStructureMilo
          ]),
          dateModification: dateModificationSql,
          dateCloture
        },
        type: QueryTypes.RAW
      }
    )) as [Array<{ datepremiereconfiguration: Date }>, number]

    const nombreSessionsCreees = sessionsCloses.filter(
      ({ datepremiereconfiguration }) =>
        datepremiereconfiguration.getTime() === dateModification.toMillis()
    ).length

    return { nombreSessionsCloses, nombreSessionsCreees }
  }

  private async inscrireEtNotifier(
    idSession: string,
    dateDebutSession: DateTime,
    idsDossierAInscrire: string[],
    tokenMilo: string
  ): Promise<Result> {
    const resultInscriptions = await this.miloClient.inscrireJeunesSession(
      tokenMilo,
      idSession,
      idsDossierAInscrire
    )
    if (isFailure(resultInscriptions)) {
      return resultInscriptions
    }
    resultInscriptions.data.forEach(inscription => {
      planifierRappelsInstanceSessionMilo(
        {
          idInstance: inscription.id.toString(),
          idDossier: inscription.idDossier.toString(),
          idSession: inscription.idSession.toString(),
          dateDebut: dateDebutSession
        },
        this.planificateurService,
        this.logger,
        this.apmService
      )
    })
    return emptySuccess()
  }

  private async modifierInscriptionsEtGererNotifications(
    idSession: string,
    dateDebutSession: DateTime,
    inscriptionsAModifier: Array<
      Omit<SessionMilo.Inscription, 'nom' | 'prenom'>
    >,
    idsDossier: Map<string, string>,
    tokenMilo: string
  ): Promise<Result> {
    const modifications = inscriptionsAModifier.map(modification => ({
      idDossier: idsDossier.get(modification.idJeune)!,
      idInstanceSession: modification.idInscription,
      ...inscriptionToStatutWithCommentaireAndDateDto(
        modification,
        dateDebutSession
      )
    }))
    for (const modification of modifications) {
      if (modification.statut === MILO_INSCRIT) {
        planifierRappelsInstanceSessionMilo(
          {
            idInstance: modification.idInstanceSession,
            idDossier: modification.idDossier,
            idSession,
            dateDebut: dateDebutSession
          },
          this.planificateurService,
          this.logger,
          this.apmService
        )
      } else {
        supprimerRappelsInstanceSessionMilo(
          modification.idInstanceSession,
          this.planificateurService,
          this.logger,
          this.apmService
        )
      }
    }

    return this.miloClient.modifierInscriptionJeunesSession(
      tokenMilo,
      modifications
    )
  }

  private async desinscrireEtSupprimerNotifications(
    inscriptionsASupprimer: Array<{ idJeune: string; idInscription: string }>,
    idsDossier: Map<string, string>,
    tokenMilo: string
  ): Promise<Result> {
    const desinscriptions = inscriptionsASupprimer.map(desinscription => {
      supprimerRappelsInstanceSessionMilo(
        desinscription.idInscription,
        this.planificateurService,
        this.logger,
        this.apmService
      )
      return {
        idDossier: idsDossier.get(desinscription.idJeune)!,
        idInstanceSession: desinscription.idInscription
      }
    })

    return this.miloClient.desinscrireJeunesSession(tokenMilo, desinscriptions)
  }
}

function dtoToSessionMilo(
  { session: sessionDto, offre: offreDto }: SessionConseillerDetailDto,
  sessionSql: SessionMiloSqlModel | undefined,
  structureMilo: StructureMilo,
  listeInscrits: InscritSessionMiloDto[],
  jeunes: Array<Pick<JeuneSqlModel, 'id' | 'idPartenaire'>>
): SessionMilo {
  const idSession = sessionDto.id.toString()
  const debut = resoudreDateMilo(
    sessionDto.dateHeureDebut,
    structureMilo.timezone
  ).toUTC()
  const miloDateMaxInscription = sessionDto.dateMaxInscription
    ? DateService.dateStringToEndOfDayUtc(
        sessionDto.dateMaxInscription,
        structureMilo.timezone
      )
    : undefined
  const dateMaxInscription = miloDateMaxInscription ?? debut
  const dateMaxDesinscription = SessionMilo.calculerDateMaxDesinscription(
    structureMilo.timezone,
    debut,
    miloDateMaxInscription
  )
  return {
    id: idSession,
    nom: sessionDto.nom,
    debut,
    fin: resoudreDateMilo(
      sessionDto.dateHeureFin,
      structureMilo.timezone
    ).toUTC(),
    animateur: sessionDto.animateur,
    lieu: sessionDto.lieu,
    nbPlacesDisponibles: sessionDto.nbPlacesDisponibles ?? undefined,
    estVisible: sessionSql?.estVisible ?? false,
    autoinscription: sessionSql?.autoinscription ?? false,
    autodesinscription: sessionSql?.autodesinscription ?? false,
    idStructureMilo: structureMilo.id,
    offre: dtoToOffre(offreDto),
    inscriptions: dtoToInscriptions(idSession, listeInscrits, jeunes),
    dateCloture: sessionSql?.dateCloture
      ? DateTime.fromJSDate(sessionSql.dateCloture)
      : undefined,
    ...(sessionSql
      ? { dateModification: DateTime.fromJSDate(sessionSql.dateModification) }
      : {}),
    commentaire: sessionDto.commentaire ?? undefined,
    dateMaxInscription,
    dateMaxDesinscription
  }
}

function dtoToOffre(offreDto: OffreDto): SessionMilo.Offre {
  const offre: SessionMilo.Offre = {
    id: offreDto.id.toString(),
    nom: offreDto.nom,
    theme: offreDto.theme,
    type: dtoToSessionMiloTypeOffre(offreDto)
  }

  if (offreDto.description) offre.description = offreDto.description
  if (offreDto.nomPartenaire) offre.nomPartenaire = offreDto.nomPartenaire

  return offre
}

function dtoToInscriptions(
  idSession: string,
  listeInscrits: InscritSessionMiloDto[],
  jeunes: Array<Pick<JeuneSqlModel, 'id' | 'idPartenaire'>>
): SessionMilo.Inscription[] {
  const mapIdPartenaireToIdJeune: Map<string, string> = jeunes.reduce(
    (resultat, jeune) => {
      resultat.set(jeune.idPartenaire!, jeune.id)
      return resultat
    },
    new Map<string, string>()
  )

  return listeInscrits
    .filter(inscription =>
      mapIdPartenaireToIdJeune.has(inscription.idDossier.toString())
    )
    .map(inscription =>
      dtoToInscription(
        idSession,
        inscription,
        mapIdPartenaireToIdJeune.get(inscription.idDossier.toString())!
      )
    )
}

function dtoToInscription(
  idSession: string,
  inscritSessionMilo: InscritSessionMiloDto,
  idJeune: string
): SessionMilo.Inscription {
  return {
    idJeune: idJeune,
    idInscription: inscritSessionMilo.idInstanceSession.toString(),
    nom: inscritSessionMilo.nom,
    prenom: inscritSessionMilo.prenom,
    statut: dtoToStatutInscription(
      inscritSessionMilo.statut,
      idSession,
      inscritSessionMilo.idDossier.toString()
    )
  }
}

function dtoToStatutInscription(
  statut: string,
  idSession: string,
  idDossier: string
): SessionMilo.Inscription.Statut {
  switch (statut) {
    case MILO_INSCRIT:
      return SessionMilo.Inscription.Statut.INSCRIT
    case MILO_REFUS_TIERS:
      return SessionMilo.Inscription.Statut.REFUS_TIERS
    case MILO_REFUS_JEUNE:
      return SessionMilo.Inscription.Statut.REFUS_JEUNE
    case MILO_PRESENT:
      return SessionMilo.Inscription.Statut.PRESENT
    default:
      const logger = new Logger('SessionMilo.dtoToStatutInscription')
      logger.error(
        `Une inscription a un statut inconnu : session ${idSession}, dossier ${idDossier}`
      )
      return SessionMilo.Inscription.Statut.INSCRIT
  }
}

function dtoToSessionMiloTypeOffre(offreDto: OffreDto): {
  code: string
  label: string
} {
  const type = offreDto.type
  switch (type) {
    case OffreTypeCode.WORKSHOP:
      return { code: type, label: 'Atelier' }
    case OffreTypeCode.COLLECTIVE_INFORMATION:
      return { code: type, label: 'Information collective' }
    default:
      const logger = new Logger('SessionMilo.dtoToSessionMiloTypeOffre')
      logger.error(
        `Une session a un type d'offre inconnu : offre ${offreDto.id}, type ${type}`
      )
      return { code: type, label: 'Atelier' }
  }
}

async function recupererIdsDossier(
  idsJeunes: string[]
): Promise<Map<string, string>> {
  const jeunes = await JeuneSqlModel.findAll({
    where: {
      id: idsJeunes
    },
    attributes: ['id', 'idPartenaire']
  })
  return jeunes.reduce((map, jeuneSql) => {
    map.set(jeuneSql.id, jeuneSql.idPartenaire!)
    return map
  }, new Map<string, string>())
}

function inscriptionToStatutWithCommentaireAndDateDto(
  inscription: Pick<SessionMilo.Inscription, 'statut' | 'commentaire'>,
  dateDebutSession: DateTime
): { statut: string; commentaire?: string; dateDebutReelle?: string } {
  switch (inscription.statut) {
    case SessionMilo.Inscription.Statut.INSCRIT:
      return { statut: MILO_INSCRIT }
    case SessionMilo.Inscription.Statut.REFUS_TIERS:
      return { statut: MILO_REFUS_TIERS }
    case SessionMilo.Inscription.Statut.REFUS_JEUNE:
      return { statut: MILO_REFUS_JEUNE, commentaire: inscription.commentaire }
    case SessionMilo.Inscription.Statut.PRESENT:
      return {
        statut: MILO_PRESENT,
        dateDebutReelle: dateDebutSession.toISODate()
      }
    default:
      throw new Error('Ça devrait pas arriver')
  }
}

function trierReinscriptionsEnDernier({
  statut
}: {
  statut: SessionMilo.Inscription.Statut
}): number {
  return statut === SessionMilo.Inscription.Statut.INSCRIT ? 1 : -1
}
