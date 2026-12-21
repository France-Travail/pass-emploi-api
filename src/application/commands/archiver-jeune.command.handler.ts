import { Inject, Injectable } from '@nestjs/common'
import { DateTime } from 'luxon'
import { CommandHandler } from '../../building-blocks/types/command-handler'
import {
  Result,
  emptySuccess,
  failure,
  isFailure
} from '../../building-blocks/types/result'
import {
  ArchiveJeune,
  ArchiveJeuneRepositoryToken
} from '../../domain/archive-jeune'
import {
  Authentification,
  AuthentificationRepositoryToken
} from '../../domain/authentification'
import { Evenement, EvenementService } from '../../domain/evenement'

import { Chat, ChatRepositoryToken } from '../../domain/chat'

import {
  MauvaiseCommandeError,
  NonTrouveError
} from '../../building-blocks/types/domain-error'
import { Jeune, JeuneRepositoryToken } from '../../domain/jeune/jeune'
import { Mail, MailServiceToken } from '../../domain/mail'
import {
  Conseiller,
  ConseillerRepositoryToken
} from '../../domain/milo/conseiller'
import {
  PlanificateurService,
  supprimerLesRappelsDeRendezVous
} from '../../domain/planificateur'
import {
  RendezVous,
  RendezVousRepositoryToken
} from '../../domain/rendez-vous/rendez-vous'
import { DateService } from '../../utils/date-service'
import { rootLogger, toEcsError } from '../../utils/logger.module'
import { ConseillerAuthorizer } from '../authorizers/conseiller-authorizer'
import { DISPOSITIFS_ACCOMPAGNES } from '../../domain/profil'

export interface ArchiverJeuneCommand {
  idJeune: string
  motif: ArchiveJeune.MotifSuppression
  dateFinAccompagnement?: DateTime
  commentaire?: string
}

@Injectable()
export class ArchiverJeuneCommandHandler extends CommandHandler<
  ArchiverJeuneCommand,
  void
> {
  readonly profilsAutorises = DISPOSITIFS_ACCOMPAGNES

  constructor(
    @Inject(JeuneRepositoryToken)
    private readonly jeuneRepository: Jeune.Repository,
    @Inject(ArchiveJeuneRepositoryToken)
    private readonly archiveJeuneRepository: ArchiveJeune.Repository,
    @Inject(ChatRepositoryToken)
    private readonly chatRepository: Chat.Repository,
    @Inject(AuthentificationRepositoryToken)
    private readonly authentificationRepository: Authentification.Repository,
    private evenementService: EvenementService,
    private conseillerAuthorizer: ConseillerAuthorizer,
    private dateService: DateService,
    @Inject(MailServiceToken)
    private readonly mailService: Mail.Service,
    @Inject(RendezVousRepositoryToken)
    private readonly rendezVousRepository: RendezVous.Repository,
    private readonly listeDeDiffusionService: Conseiller.ListeDeDiffusion.Service,
    private readonly planificateurService: PlanificateurService,
    @Inject(ConseillerRepositoryToken)
    private readonly conseillerRepository: Conseiller.Repository
  ) {
    super('ArchiverJeuneCommandHandler')
  }

  async authorize(
    command: ArchiverJeuneCommand,
    utilisateur: Authentification.Utilisateur
  ): Promise<Result> {
    return this.conseillerAuthorizer.autoriserConseillerPourSonJeune(
      command.idJeune,
      utilisateur
    )
  }

  async handle(command: ArchiverJeuneCommand): Promise<Result> {
    const jeune = await this.jeuneRepository.get(command.idJeune)
    if (!jeune) {
      return failure(new NonTrouveError('Jeune', command.idJeune))
    }

    const verificationDate = this.verifierDateFinAccompagnement(command, jeune)
    if (isFailure(verificationDate)) return verificationDate

    if (Jeune.estVenuSeul(jeune)) {
      return this.rendreAutonome(command, jeune)
    }

    await this.authentificationRepository.deleteUtilisateurIdp(command.idJeune)

    const resultArchiver = await this.archiver(command, jeune)
    if (isFailure(resultArchiver)) return resultArchiver

    await this.jeuneRepository.supprimer(command.idJeune)
    this.supprimerLeChat(command.idJeune)

    this.mailService
      .envoyerEmailJeuneArchive(jeune, command.motif, command.commentaire)
      .catch(e =>
        rootLogger.error(
          {
            context: 'ArchiverJeuneCommandHandler',
            labels: { jeune_id: command.idJeune, etape: 'mail' },
            error: toEcsError(e)
          },
          "Échec lors de l'envoi du mail au jeune"
        )
      )

    return emptySuccess()
  }

  // Jeune venu seul avant d'être repris par un conseiller : il garde son
  // compte, son plan d'action et son questionnaire, et redevient non
  // accompagné. L'archive garde les stats de fin d'accompagnement.
  private async rendreAutonome(
    command: ArchiverJeuneCommand,
    jeune: Jeune
  ): Promise<Result> {
    const resultArchiver = await this.archiver(command, jeune)
    if (isFailure(resultArchiver)) return resultArchiver

    await this.jeuneRepository.rendreAutonome(Jeune.rendreAutonome(jeune))
    this.supprimerLeChat(command.idJeune)
    await this.detacherDeLAncienConseiller(jeune)

    rootLogger.info(
      {
        context: 'ArchiverJeuneCommandHandler',
        event: { action: 'jeune_rendu_autonome', outcome: 'success' },
        labels: {
          jeune_id: command.idJeune,
          ancien_dispositif: jeune.dispositif ?? 'null'
        }
      },
      'jeune_rendu_autonome'
    )
    return emptySuccess()
  }

  private async archiver(
    command: ArchiverJeuneCommand,
    jeune: Jeune
  ): Promise<Result> {
    const metadonneesArchive: ArchiveJeune.Metadonnees = {
      idJeune: command.idJeune,
      email: jeune.email,
      prenomJeune: jeune.firstName,
      nomJeune: jeune.lastName,
      structure: jeune.structure,
      dateCreation: jeune.creationDate.toJSDate(),
      datePremiereConnexion: jeune.datePremiereConnexion?.toJSDate(),
      dateDerniereConnexion: jeune.dateDerniereConnexion?.toJSDate(),
      dateFinAccompagnement: command.dateFinAccompagnement?.toJSDate(),
      motif: command.motif,
      commentaire: command.commentaire,
      dateArchivage: this.dateService.nowJs(),
      idPartenaire: jeune.idPartenaire,
      dispositif: jeune.dispositif ?? undefined
    }

    try {
      return await this.archiveJeuneRepository.archiver(metadonneesArchive)
    } catch (e) {
      this.logger.error(e)
      return emptySuccess()
    }
  }

  private async detacherDeLAncienConseiller(jeune: Jeune): Promise<void> {
    if (jeune.conseiller) {
      await this.listeDeDiffusionService.enleverLesJeunesDuConseiller(
        jeune.conseiller.id,
        [jeune.id]
      )
    }

    const rendezVousAVenir =
      await this.rendezVousRepository.getAllAVenirDuJeune(jeune.id)
    for (const rendezVous of rendezVousAVenir) {
      if (RendezVous.doitEtreSupprimeSansLeJeune(rendezVous, jeune.id)) {
        await this.supprimerLeRendezVous(rendezVous)
      } else {
        await this.rendezVousRepository.save(
          RendezVous.sansLeJeune(rendezVous, jeune.id)
        )
      }
    }
  }

  private async supprimerLeRendezVous(rendezVous: RendezVous): Promise<void> {
    const icsSequence = rendezVous.invitation
      ? await this.rendezVousRepository.getAndIncrementRendezVousIcsSequence(
          rendezVous.id
        )
      : undefined
    await this.rendezVousRepository.delete(rendezVous.id)
    await supprimerLesRappelsDeRendezVous(
      rendezVous.id,
      this.planificateurService,
      this.logger,
      this.apmService
    )

    if (!rendezVous.invitation) return
    const createur = await this.conseillerRepository.get(rendezVous.createur.id)
    if (!createur) return
    this.mailService
      .envoyerMailRendezVous(
        createur,
        rendezVous,
        RendezVous.Operation.SUPPRESSION,
        icsSequence
      )
      .catch(e =>
        rootLogger.error(
          {
            context: 'ArchiverJeuneCommandHandler',
            labels: { rendez_vous_id: rendezVous.id, etape: 'mail_rdv' },
            error: toEcsError(e)
          },
          "Échec lors de l'envoi au conseiller du mail d'annulation du rendez-vous"
        )
      )
  }

  private supprimerLeChat(idJeune: string): void {
    this.chatRepository.supprimerChat(idJeune).catch(e =>
      rootLogger.error(
        {
          context: 'ArchiverJeuneCommandHandler',
          labels: { jeune_id: idJeune, etape: 'chat' },
          error: toEcsError(e)
        },
        'Échec lors de la suppression du chat du jeune'
      )
    )
  }

  async monitor(utilisateur: Authentification.Utilisateur): Promise<void> {
    await this.evenementService.creer(
      Evenement.Code.COMPTE_ARCHIVE,
      utilisateur
    )
  }

  private verifierDateFinAccompagnement(
    command: ArchiverJeuneCommand,
    jeune: Jeune
  ): Result {
    if (
      command.dateFinAccompagnement &&
      command.dateFinAccompagnement < jeune.creationDate
    ) {
      return failure(
        new MauvaiseCommandeError(
          'Le date de fin d’accompagnement doit être postérieure à la date de création du bénéficiaire'
        )
      )
    }
    if (
      command.dateFinAccompagnement &&
      command.dateFinAccompagnement > this.dateService.now()
    ) {
      return failure(
        new MauvaiseCommandeError(
          'Le date de fin d’accompagnement ne peut pas être dans le futur'
        )
      )
    }

    return emptySuccess()
  }
}
