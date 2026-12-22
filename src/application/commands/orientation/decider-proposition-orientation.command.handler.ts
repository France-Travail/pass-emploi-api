import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Command } from '../../../building-blocks/types/command'
import { CommandHandler } from '../../../building-blocks/types/command-handler'
import {
  DroitsInsuffisants,
  NonTrouveError
} from '../../../building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  isFailure,
  Result
} from '../../../building-blocks/types/result'
import { Authentification } from '../../../domain/authentification'
import {
  Exploration,
  ExplorationRepositoryToken
} from '../../../domain/orientation/exploration'
import { estInvite, TOUT_PROFIL } from '../../../domain/profil'
import { DateService } from '../../../utils/date-service'
import { JeuneAuthorizer } from '../../authorizers/jeune-authorizer'
import { JeuneInviteAuthorizer } from '../../authorizers/jeune-invite-authorizer'

export interface DeciderPropositionOrientationCommand extends Command {
  idJeune: string
  idExploration: string
  idProposition: string
  decision: Exploration.Decision
}

@Injectable()
export class DeciderPropositionOrientationCommandHandler extends CommandHandler<
  DeciderPropositionOrientationCommand,
  void
> {
  readonly profilsAutorises = TOUT_PROFIL

  constructor(
    private readonly jeuneAuthorizer: JeuneAuthorizer,
    private readonly jeuneInviteAuthorizer: JeuneInviteAuthorizer,
    @Inject(ExplorationRepositoryToken)
    private readonly explorationRepository: Exploration.Repository,
    private readonly dateService: DateService,
    private readonly configService: ConfigService
  ) {
    super('DeciderPropositionOrientationCommandHandler')
  }

  async authorize(
    command: DeciderPropositionOrientationCommand,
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

  async handle(command: DeciderPropositionOrientationCommand): Promise<Result> {
    const exploration = await this.explorationRepository.recupererDuJeune(
      command.idExploration,
      command.idJeune
    )
    if (!exploration) {
      return failure(new NonTrouveError('Exploration', command.idExploration))
    }

    const result = Exploration.decider(
      exploration,
      command.idProposition,
      command.decision,
      this.dateService.now()
    )
    if (isFailure(result)) return result

    await this.explorationRepository.sauvegarderDecision(result.data)
    return emptySuccess()
  }

  async monitor(): Promise<void> {
    return
  }
}
