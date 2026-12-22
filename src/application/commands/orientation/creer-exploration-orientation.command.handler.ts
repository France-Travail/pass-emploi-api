import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import {
  Transaction,
  TransactionServiceToken
} from '../../../building-blocks/transaction'
import { Command } from '../../../building-blocks/types/command'
import { CommandHandler } from '../../../building-blocks/types/command-handler'
import { DroitsInsuffisants } from '../../../building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  isFailure,
  Result,
  success
} from '../../../building-blocks/types/result'
import { Authentification } from '../../../domain/authentification'
import { Evenement, EvenementService } from '../../../domain/evenement'
import {
  Exploration,
  ExplorationRepositoryToken
} from '../../../domain/orientation/exploration'
import {
  ReferentielRome,
  ReferentielRomeRepositoryToken
} from '../../../domain/orientation/referentiel-rome'
import { estInvite, TOUT_PROFIL } from '../../../domain/profil'
import { JeuneAuthorizer } from '../../authorizers/jeune-authorizer'
import { JeuneInviteAuthorizer } from '../../authorizers/jeune-invite-authorizer'
import { toExplorationOrientationQueryModel } from '../../queries/query-mappers/orientation.query-mapper'
import { ExplorationOrientationQueryModel } from '../../queries/query-models/orientation.query-model'

export interface CreerExplorationOrientationCommand extends Command {
  idJeune: string
  codesCentreInteret: string[]
}

@Injectable()
export class CreerExplorationOrientationCommandHandler extends CommandHandler<
  CreerExplorationOrientationCommand,
  ExplorationOrientationQueryModel
> {
  readonly profilsAutorises = TOUT_PROFIL

  constructor(
    private readonly jeuneAuthorizer: JeuneAuthorizer,
    private readonly jeuneInviteAuthorizer: JeuneInviteAuthorizer,
    @Inject(ReferentielRomeRepositoryToken)
    private readonly referentielRomeRepository: ReferentielRome.Repository,
    @Inject(ExplorationRepositoryToken)
    private readonly explorationRepository: Exploration.Repository,
    private readonly explorationFactory: Exploration.Factory,
    private readonly evenementService: EvenementService,
    private readonly configService: ConfigService,
    @Inject(TransactionServiceToken)
    private readonly transactionService: Transaction.Service
  ) {
    super('CreerExplorationOrientationCommandHandler')
  }

  async authorize(
    command: CreerExplorationOrientationCommand,
    utilisateur: Authentification.Utilisateur
  ): Promise<Result> {
    if (!this.configService.get<boolean>('appJeuneActif')) {
      return failure(new DroitsInsuffisants())
    }

    if (estInvite(utilisateur.profil.structure)) {
      return this.jeuneInviteAuthorizer.autoriserLInvite(
        command.idJeune,
        utilisateur
      )
    }
    return this.jeuneAuthorizer.autoriserLeJeune(command.idJeune, utilisateur)
  }

  async handle(
    command: CreerExplorationOrientationCommand,
    utilisateur: Authentification.Utilisateur
  ): Promise<Result<ExplorationOrientationQueryModel>> {
    const entrees = { codesCentreInteret: command.codesCentreInteret }
    const validation = Exploration.validerEntrees(entrees)
    if (isFailure(validation)) return validation

    const fichesCandidates =
      await this.referentielRomeRepository.trouverFichesActivesLiees(
        entrees.codesCentreInteret
      )
    const exploration = this.explorationFactory.creer(
      command.idJeune,
      utilisateur.profil,
      entrees,
      fichesCandidates
    )

    await this.transactionService.executer(async () => {
      await this.explorationRepository.save(exploration)
      return emptySuccess()
    })

    const fiches = await this.referentielRomeRepository.recupererFiches(
      exploration.propositions.map(({ codeRome }) => codeRome)
    )
    return success(toExplorationOrientationQueryModel(exploration, fiches))
  }

  async monitor(utilisateur: Authentification.Utilisateur): Promise<void> {
    await this.evenementService.creer(
      Evenement.Code.ORIENTATION_EXPLORATION_CREEE,
      utilisateur
    )
  }

  protected labelsDuLog(
    result: Result<ExplorationOrientationQueryModel>
  ): Record<string, string | string[]> | undefined {
    if (isFailure(result)) return undefined

    return {
      orientation_nb_propositions: String(result.data.propositions.length)
    }
  }
}
