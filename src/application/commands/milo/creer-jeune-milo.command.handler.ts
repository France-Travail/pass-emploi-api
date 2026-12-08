import { Inject, Injectable } from '@nestjs/common'
import { Command } from '../../../building-blocks/types/command'
import { CommandHandler } from '../../../building-blocks/types/command-handler'
import {
  DossierExisteDejaError,
  EmailDejaUtiliseError,
  EmailExisteDejaMiloError,
  JeuneSansConseillerARattacherError,
  MauvaiseCommandeError,
  NonTrouveError
} from '../../../building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  isFailure,
  isSuccess,
  Result,
  success
} from '../../../building-blocks/types/result'
import { estMilo, Profil, TOUT_MILO } from '../../../domain/profil'
import {
  Authentification,
  AuthentificationRepositoryToken
} from '../../../domain/authentification'
import { Chat, ChatRepositoryToken } from '../../../domain/chat'
import {
  Conseiller,
  ConseillerRepositoryToken
} from '../../../domain/milo/conseiller'
import { Jeune, JeuneRepositoryToken } from '../../../domain/jeune/jeune'
import {
  JeuneMilo,
  JeuneMiloRepositoryToken
} from '../../../domain/milo/jeune.milo'
import { ConseillerAuthorizer } from '../../authorizers/conseiller-authorizer'
import { IdentiteJeuneQueryModel } from '../../queries/query-models/jeunes.query-model'
import { OidcClient } from '../../../infrastructure/clients/oidc-client.db'
import { Evenement, EvenementService } from '../../../domain/evenement'
import { rootLogger, toEcsError } from '../../../utils/logger.module'
import {
  Transaction,
  TransactionServiceToken
} from '../../../building-blocks/transaction'

export interface CreerJeuneMiloCommand extends Command {
  idPartenaire: string
  nom: string
  prenom: string
  email: string
  idConseiller: string
  dispositif: Profil.DispositifMilo
  surcharge?: boolean
  peutVoirLeCompteurDesHeures: boolean
  confirmerRattachement?: boolean
  accessToken: string
}

@Injectable()
export class CreerJeuneMiloCommandHandler extends CommandHandler<
  CreerJeuneMiloCommand,
  IdentiteJeuneQueryModel
> {
  readonly profilsAutorises = TOUT_MILO

  constructor(
    private readonly conseillerAuthorizer: ConseillerAuthorizer,
    @Inject(JeuneMiloRepositoryToken)
    private readonly miloJeuneRepository: JeuneMilo.Repository,
    @Inject(JeuneRepositoryToken)
    private readonly jeuneRepository: Jeune.Repository,
    @Inject(AuthentificationRepositoryToken)
    private readonly authentificationRepository: Authentification.Repository,
    @Inject(ConseillerRepositoryToken)
    private readonly conseillerRepository: Conseiller.Repository,
    @Inject(ChatRepositoryToken)
    private readonly chatRepository: Chat.Repository,
    private readonly jeuneFactory: Jeune.Factory,
    private readonly oidcClient: OidcClient,
    private readonly evenementService: EvenementService,
    @Inject(TransactionServiceToken)
    private readonly transactionService: Transaction.Service
  ) {
    super('CreerJeuneMiloCommandHandler')
  }

  async handle(
    command: CreerJeuneMiloCommand,
    utilisateur?: Authentification.Utilisateur
  ): Promise<Result<IdentiteJeuneQueryModel>> {
    const conseiller = await this.conseillerRepository.get(command.idConseiller)
    if (!conseiller) {
      return failure(new NonTrouveError('Conseiller', command.idConseiller))
    }

    const [jeuneByEmail, jeuneByIdDossier] = await Promise.all([
      this.jeuneRepository.getByEmail(command.email, {
        includeConseiller: true
      }),
      this.miloJeuneRepository.getByIdDossier(command.idPartenaire, {
        includeConseiller: true
      })
    ])
    if (jeuneByEmail && Jeune.estAccompagne(jeuneByEmail)) {
      if (estMilo(jeuneByEmail.structure)) {
        return failure(
          new EmailExisteDejaMiloError(
            command.email,
            jeuneByEmail.conseiller?.email
          )
        )
      } else {
        return failure(new EmailExisteDejaMiloError(command.email))
      }
    }
    if (isSuccess(jeuneByIdDossier)) {
      return failure(
        new DossierExisteDejaError(
          command.idPartenaire,
          command.email,
          jeuneByIdDossier.data.conseiller?.email
        )
      )
    }
    if (
      jeuneByEmail &&
      !Jeune.correspondALIdentite(jeuneByEmail, {
        nom: command.nom,
        prenom: command.prenom
      })
    ) {
      return failure(new EmailDejaUtiliseError())
    }
    if (jeuneByEmail && !command.confirmerRattachement) {
      return failure(
        new JeuneSansConseillerARattacherError(
          jeuneByEmail.firstName,
          jeuneByEmail.lastName
        )
      )
    }

    const idpToken = await this.oidcClient.exchangeToken(
      command.accessToken,
      Profil.Structure.MILO
    )
    const result = await this.miloJeuneRepository.creerJeune(
      command.idPartenaire,
      idpToken,
      command.surcharge
    )

    if (isFailure(result)) {
      return result
    }

    if (result.data.existeDejaChezMilo && result.data.idAuthentification) {
      const utilisateurMilo =
        await this.authentificationRepository.getJeuneByStructureEtDispositifs(
          result.data.idAuthentification,
          TOUT_MILO
        )
      if (utilisateurMilo) {
        return failure(
          new MauvaiseCommandeError(
            'Utilisateur déjà créé, veuillez contacter le support.'
          )
        )
      }
    }
    if (jeuneByEmail && !result.data.idAuthentification) {
      return failure(
        new MauvaiseCommandeError(
          "Le compte Mission Locale du jeune n'a pas pu être identifié, veuillez contacter le support."
        )
      )
    }

    let jeune: Jeune
    if (jeuneByEmail) {
      const rattachement = await this.rattacherLeJeune(
        jeuneByEmail,
        command,
        conseiller,
        result.data.idAuthentification!
      )
      if (isFailure(rattachement)) {
        return rattachement
      }
      jeune = rattachement.data
    } else {
      jeune = await this.creerLeJeune(
        command,
        command.email,
        conseiller,
        result.data.idAuthentification
      )
    }

    this.recupererStructure(jeune, idpToken)
    await this.chatRepository.initializeChatIfNotExists(jeune.id, conseiller.id)

    if (jeuneByEmail && utilisateur) {
      await this.tracerLeRattachement(utilisateur, jeune.id)
    }

    return success({
      id: jeune.id,
      prenom: jeune.firstName,
      nom: jeune.lastName
    })
  }

  async authorize(
    command: CreerJeuneMiloCommand,
    utilisateur: Authentification.Utilisateur
  ): Promise<Result> {
    return this.conseillerAuthorizer.autoriserLeConseiller(
      command.idConseiller,
      utilisateur
    )
  }

  async monitor(): Promise<void> {
    return
  }

  private async rattacherLeJeune(
    jeuneNonAccompagne: Jeune,
    command: CreerJeuneMiloCommand,
    conseiller: Conseiller,
    idAuthentificationMilo: string
  ): Promise<Result<Jeune>> {
    const jeuneRattache = Jeune.rattacherAUneMissionLocale(
      jeuneNonAccompagne,
      conseiller,
      {
        idPartenaire: command.idPartenaire,
        dispositif: command.dispositif,
        peutVoirLeCompteurDesHeures: command.peutVoirLeCompteurDesHeures
      }
    )
    const enregistrement = await this.transactionService.executer(async () => {
      await this.jeuneRepository.save(jeuneRattache)
      const identifiantRemplace =
        await this.authentificationRepository.remplacerIdAuthentificationJeune(
          jeuneRattache.id,
          idAuthentificationMilo
        )
      return identifiantRemplace
        ? emptySuccess()
        : failure(new EmailExisteDejaMiloError(command.email, conseiller.email))
    })
    if (isFailure(enregistrement)) {
      return enregistrement
    }
    rootLogger.info(
      {
        context: this.constructor.name,
        event: { action: 'jeune_rattache_milo', outcome: 'success' },
        labels: {
          jeune_id: jeuneRattache.id,
          conseiller_id: conseiller.id,
          dispositif_precedent: jeuneNonAccompagne.dispositif ?? 'null',
          dispositif: command.dispositif
        }
      },
      'jeune_rattache_milo'
    )
    return success(jeuneRattache)
  }

  private async tracerLeRattachement(
    utilisateur: Authentification.Utilisateur,
    idJeune: string
  ): Promise<void> {
    try {
      await this.evenementService.creer(
        Evenement.Code.COMPTE_RATTACHE_MILO,
        utilisateur
      )
    } catch (e) {
      rootLogger.error(
        {
          context: this.constructor.name,
          event: {
            action: 'evenement_rattachement_milo_enregistre',
            outcome: 'failure'
          },
          labels: { jeune_id: idJeune },
          error: toEcsError(e)
        },
        'evenement_rattachement_milo_enregistre'
      )
    }
  }

  private async creerLeJeune(
    command: CreerJeuneMiloCommand,
    lowerCaseEmail: string,
    conseiller: Conseiller,
    idAuthentificationMilo: string | undefined
  ): Promise<Jeune> {
    const jeuneACreer: Jeune.Factory.ACreer = {
      nom: command.nom,
      prenom: command.prenom,
      email: lowerCaseEmail,
      structure: Profil.Structure.MILO,
      conseiller,
      idPartenaire: command.idPartenaire,
      dispositif: command.dispositif,
      peutVoirLeCompteurDesHeures: command.peutVoirLeCompteurDesHeures
    }

    const nouveauJeune = this.jeuneFactory.creer(jeuneACreer)
    await this.jeuneRepository.save(nouveauJeune)
    await this.authentificationRepository.updateJeune({
      id: nouveauJeune.id,
      idAuthentification: idAuthentificationMilo
    })
    return nouveauJeune
  }

  private async recupererStructure(
    jeune: Jeune,
    idpToken: string
  ): Promise<void> {
    try {
      const resultDossier = await this.miloJeuneRepository.getDossier(
        jeune.idPartenaire!,
        async () => idpToken
      )
      if (isSuccess(resultDossier)) {
        const codeStructure = resultDossier.data.codeStructure
        await this.miloJeuneRepository.save(jeune, codeStructure)
      }
    } catch (e) {
      this.logger.warn(e)
    }
  }
}
