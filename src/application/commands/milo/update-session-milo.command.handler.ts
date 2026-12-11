import { Inject, Injectable } from '@nestjs/common'
import { Command } from 'src/building-blocks/types/command'
import { CommandHandler } from 'src/building-blocks/types/command-handler'
import { GetEvenementsEnConflitQueryGetter } from 'src/application/queries/query-getters/get-evenements-en-conflit.query.getter.db'
import {
  ConflitInscriptionQueryModel,
  EvenementEnConflitQueryModel,
  ResultatInscriptionsSessionQueryModel
} from 'src/application/queries/query-models/evenement-en-conflit.query-model'
import { isFailure, Result, success } from 'src/building-blocks/types/result'
import { Authentification } from 'src/domain/authentification'
import { Profil, TOUT_MILO } from 'src/domain/profil'
import { Conseiller } from 'src/domain/milo/conseiller'
import { ConseillerMiloRepositoryToken } from 'src/domain/milo/conseiller.milo.db'
import {
  SessionMilo,
  SessionMiloRepositoryToken
} from 'src/domain/milo/session.milo'
import { OidcClient } from 'src/infrastructure/clients/oidc-client.db'
import { Jeune, JeuneRepositoryToken } from '../../../domain/jeune/jeune'
import { Notification } from '../../../domain/notification/notification'
import { DateService } from '../../../utils/date-service'
import { ConseillerAuthorizer } from '../../authorizers/conseiller-authorizer'
import { Evenement, EvenementService } from '../../../domain/evenement'
import Inscription = SessionMilo.Inscription

export interface UpdateSessionMiloCommand extends Command {
  idSession: string
  idConseiller: string
  accessToken: string
  estVisible?: boolean
  autoinscription?: boolean
  autodesinscription?: boolean
  inscriptions?: SessionMilo.Modification.Inscription[]
}

@Injectable()
export class UpdateSessionMiloCommandHandler extends CommandHandler<
  UpdateSessionMiloCommand,
  ResultatInscriptionsSessionQueryModel
> {
  readonly profilsAutorises = TOUT_MILO

  constructor(
    @Inject(ConseillerMiloRepositoryToken)
    private conseillerMiloRepository: Conseiller.Milo.Repository,
    @Inject(SessionMiloRepositoryToken)
    private sessionMiloRepository: SessionMilo.Repository,
    @Inject(JeuneRepositoryToken)
    private jeuneRepository: Jeune.Repository,
    private oidcClient: OidcClient,
    private dateService: DateService,
    private conseillerAuthorizer: ConseillerAuthorizer,
    private notificationService: Notification.Service,
    private evenementService: EvenementService,
    private getEvenementsEnConflitQueryGetter: GetEvenementsEnConflitQueryGetter
  ) {
    super('UpdateSessionMiloCommandHandler')
  }

  async handle(
    command: UpdateSessionMiloCommand,
    utilisateur: Authentification.Utilisateur
  ): Promise<Result<ResultatInscriptionsSessionQueryModel>> {
    const conseillerMiloResult = await this.conseillerMiloRepository.get(
      command.idConseiller
    )
    if (isFailure(conseillerMiloResult)) {
      return conseillerMiloResult
    }
    const { structure: structureConseiller } = conseillerMiloResult.data

    const idpToken = await this.oidcClient.exchangeToken(
      command.accessToken,
      Profil.Structure.MILO
    )

    const resultSession = await this.sessionMiloRepository.getForConseiller(
      command.idSession,
      structureConseiller,
      idpToken
    )
    if (isFailure(resultSession)) return resultSession
    const session = resultSession.data

    const sessionModifiee = SessionMilo.modifier(
      session,
      this.dateService.now(),
      {
        nouvelleVisibilite: command.estVisible,
        nouvelleAutoinscription: command.autoinscription,
        nouvelleAutodesinscription: command.autodesinscription
      }
    )

    const inscriptions = command.inscriptions ?? []
    const conflits = await this.getEvenementsEnConflitQueryGetter.handle({
      idsJeunes: SessionMilo.idsJeunesAInscrire(session, inscriptions),
      debut: session.debut,
      idEvenementExclu: session.id,
      typeUtilisateur: Authentification.Type.CONSEILLER,
      tokenMilo: idpToken
    })
    const inscriptionsSansConflit = inscriptions.filter(
      ({ idJeune, statut }) =>
        statut !== SessionMilo.Modification.StatutInscription.INSCRIT ||
        !conflits.has(idJeune)
    )

    const resultInscriptions = SessionMilo.extraireInscriptionsATraiter(
      session,
      inscriptionsSansConflit
    )
    if (isFailure(resultInscriptions)) {
      return resultInscriptions
    }
    const inscriptionsATraiter = resultInscriptions.data

    const resultSave = await this.sessionMiloRepository.save(
      sessionModifiee,
      inscriptionsATraiter,
      idpToken
    )
    if (isFailure(resultSave)) return resultSave

    const [
      jeunesANotifierInscription = [],
      jeunesModifiesANotifierDesinscription = [],
      jeunesSupprimesANotifierDesinscription = []
    ] = await Promise.all([
      this.jeuneRepository.findAll(inscriptionsATraiter.idsJeunesAInscrire),
      this.jeuneRepository.findAll(
        trouverListesJeunesModifiesPourDesinscription(
          inscriptionsATraiter.inscriptionsAModifier
        )
      ),
      this.jeuneRepository.findAll(
        inscriptionsATraiter.inscriptionsASupprimer.map(
          inscription => inscription.idJeune
        )
      )
    ])

    if (jeunesANotifierInscription.length) {
      this.notificationService.notifierInscriptionSession(
        session.id,
        session.nom,
        session.debut,
        jeunesANotifierInscription
      )
      this.evenementService.creer(
        Evenement.Code.SESSION_INSCRIPTION,
        utilisateur
      )
    }

    const jeunesANotifierDesinscription =
      jeunesModifiesANotifierDesinscription.concat(
        jeunesSupprimesANotifierDesinscription
      )
    if (jeunesANotifierDesinscription.length) {
      this.notificationService.notifierDesinscriptionSession(
        session.id,
        session.nom,
        session.debut,
        jeunesANotifierDesinscription
      )
    }

    return success({ conflits: await this.decrireConflits(conflits) })
  }

  private async decrireConflits(
    conflits: Map<string, EvenementEnConflitQueryModel[]>
  ): Promise<ConflitInscriptionQueryModel[]> {
    if (!conflits.size) return []
    const jeunes = await this.jeuneRepository.findAll([...conflits.keys()])
    return [...conflits].map(([idJeune, evenements]) => {
      const jeune = jeunes.find(({ id }) => id === idJeune)
      return {
        jeune: {
          id: idJeune,
          nom: jeune?.lastName ?? '',
          prenom: jeune?.firstName ?? ''
        },
        evenements
      }
    })
  }

  async authorize(
    command: UpdateSessionMiloCommand,
    utilisateur: Authentification.Utilisateur
  ): Promise<Result> {
    return this.conseillerAuthorizer.autoriserLeConseiller(
      command.idConseiller,
      utilisateur
    )
  }

  async monitor(
    utilisateur: Authentification.Utilisateur,
    command: UpdateSessionMiloCommand
  ): Promise<void> {
    if (Authentification.estConseiller(utilisateur.type)) {
      if (command.estVisible !== undefined) {
        this.evenementService.creer(
          Evenement.Code.SESSION_MODIFICATION,
          utilisateur
        )
      }
    }
  }
}

function trouverListesJeunesModifiesPourDesinscription(
  inscriptionsModifiees: Array<Omit<Inscription, 'nom' | 'prenom'>>
): string[] {
  return inscriptionsModifiees
    .filter(inscription => inscription.statut !== Inscription.Statut.INSCRIT)
    .map(inscription => inscription.idJeune)
}
