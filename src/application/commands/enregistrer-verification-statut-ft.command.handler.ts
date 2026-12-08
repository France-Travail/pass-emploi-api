import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Command } from '../../building-blocks/types/command'
import { CommandHandler } from '../../building-blocks/types/command-handler'
import { NonTrouveError } from '../../building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  isFailure,
  Result,
  success
} from '../../building-blocks/types/result'
import {
  Transaction,
  TransactionServiceToken
} from '../../building-blocks/transaction'
import {
  Authentification,
  AuthentificationRepositoryToken
} from '../../domain/authentification'
import {
  VerificationStatutFT,
  VerificationStatutFTRepositoryToken
} from '../../domain/jeune/verification-statut-ft'
import { TOUT_PROFIL } from '../../domain/profil'
import { DateService } from '../../utils/date-service'
import { rootLogger } from '../../utils/logger.module'
import {
  queryModelAvecStatutFT,
  UtilisateurAvecStatutFTQueryModel
} from '../queries/query-models/authentification.query-model'

const CONTEXT_LOG = 'EnregistrerVerificationStatutFTCommandHandler'

export interface EnregistrerVerificationStatutFTCommand extends Command {
  idAuthentification: string
  resultat:
    { dispositif: VerificationStatutFT.DispositifVerifie } | { echec: true }
}

// Appelé par connect (clé d'API) après interrogation de l'API Statut FT
@Injectable()
export class EnregistrerVerificationStatutFTCommandHandler extends CommandHandler<
  EnregistrerVerificationStatutFTCommand,
  UtilisateurAvecStatutFTQueryModel
> {
  readonly profilsAutorises = TOUT_PROFIL

  constructor(
    @Inject(VerificationStatutFTRepositoryToken)
    private readonly verificationStatutFTRepository: VerificationStatutFT.Repository,
    @Inject(AuthentificationRepositoryToken)
    private readonly authentificationRepository: Authentification.Repository,
    @Inject(TransactionServiceToken)
    private readonly transactionService: Transaction.Service,
    private readonly configService: ConfigService,
    private readonly dateService: DateService
  ) {
    super(CONTEXT_LOG)
  }

  async handle(
    command: EnregistrerVerificationStatutFTCommand
  ): Promise<Result<UtilisateurAvecStatutFTQueryModel>> {
    const maintenant = this.dateService.now()

    const enregistrement = await this.transactionService.executer(async () => {
      const verification =
        await this.verificationStatutFTRepository.getPourMiseAJour(
          command.idAuthentification
        )
      if (!verification) {
        return failure(new NonTrouveError('Jeune', command.idAuthentification))
      }

      const verificationMiseAJour =
        'echec' in command.resultat
          ? VerificationStatutFT.enregistrerEchec(verification, maintenant)
          : VerificationStatutFT.enregistrerVerification(
              verification,
              command.resultat.dispositif,
              maintenant
            )
      await this.verificationStatutFTRepository.save(verificationMiseAJour)
      return success({ avant: verification, apres: verificationMiseAJour })
    })
    if (isFailure(enregistrement)) return enregistrement

    const { avant, apres } = enregistrement.data
    journaliser(command, avant, apres)

    const utilisateur = await this.authentificationRepository.getJeuneById(
      apres.idJeune
    )
    if (!utilisateur) {
      return failure(new NonTrouveError('Jeune', command.idAuthentification))
    }

    const doitVerifierStatutFT =
      this.configService.get('features')?.verificationStatutFT === true &&
      VerificationStatutFT.doitVerifierStatutFT(apres, maintenant)
    return success(queryModelAvecStatutFT(utilisateur, doitVerifierStatutFT))
  }

  async authorize(): Promise<Result> {
    return emptySuccess()
  }

  async monitor(): Promise<void> {
    return
  }
}

function journaliser(
  command: EnregistrerVerificationStatutFTCommand,
  avant: VerificationStatutFT,
  apres: VerificationStatutFT
): void {
  const labels = { jeune_id: avant.idJeune }

  if ('echec' in command.resultat) {
    rootLogger.warn(
      {
        context: CONTEXT_LOG,
        event: {
          action: 'verification_statut_ft_recorded',
          outcome: 'failure'
        },
        labels
      },
      'verification_statut_ft_recorded'
    )
    return
  }

  rootLogger.info(
    {
      context: CONTEXT_LOG,
      event: { action: 'verification_statut_ft_recorded', outcome: 'success' },
      labels: {
        ...labels,
        dispositif_recu: command.resultat.dispositif,
        jeune_non_accompagne:
          VerificationStatutFT.estJeuneFTNonAccompagne(avant)
      }
    },
    'verification_statut_ft_recorded'
  )

  if (avant.dispositif !== apres.dispositif) {
    rootLogger.info(
      {
        context: CONTEXT_LOG,
        event: { action: 'dispositif_ft_changed', outcome: 'success' },
        labels: {
          ...labels,
          ancien_dispositif: avant.dispositif ?? 'null',
          nouveau_dispositif: apres.dispositif ?? 'null'
        }
      },
      'dispositif_ft_changed'
    )
  }
}
