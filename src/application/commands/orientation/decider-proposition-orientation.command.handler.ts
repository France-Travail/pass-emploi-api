import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { DateTime } from 'luxon'
import { Command } from '../../../building-blocks/types/command'
import { CommandHandler } from '../../../building-blocks/types/command-handler'
import {
  DroitsInsuffisants,
  NonTrouveError
} from '../../../building-blocks/types/domain-error'
import {
  failure,
  isFailure,
  Result,
  success
} from '../../../building-blocks/types/result'
import { Authentification } from '../../../domain/authentification'
import {
  AlgoOrientation,
  AlgoOrientationToken
} from '../../../domain/orientation/algo-orientation'
import {
  Exploration,
  ExplorationRepositoryToken
} from '../../../domain/orientation/exploration'
import {
  ReferentielRome,
  ReferentielRomeRepositoryToken
} from '../../../domain/orientation/referentiel-rome'
import { estInvite, TOUT_PROFIL } from '../../../domain/profil'
import { DateService } from '../../../utils/date-service'
import { JeuneAuthorizer } from '../../authorizers/jeune-authorizer'
import { JeuneInviteAuthorizer } from '../../authorizers/jeune-invite-authorizer'
import { toMetiersOrientationQueryModel } from '../../queries/query-mappers/orientation.query-mapper'
import {
  DecisionPropositionOrientationQueryModel,
  ResultatExplorationOrientationQueryModel
} from '../../queries/query-models/orientation.query-model'

export interface DeciderPropositionOrientationCommand extends Command {
  idJeune: string
  idExploration: string
  idProposition: string
  decision: Exploration.Decision
}

@Injectable()
export class DeciderPropositionOrientationCommandHandler extends CommandHandler<
  DeciderPropositionOrientationCommand,
  DecisionPropositionOrientationQueryModel
> {
  readonly profilsAutorises = TOUT_PROFIL

  constructor(
    private readonly jeuneAuthorizer: JeuneAuthorizer,
    private readonly jeuneInviteAuthorizer: JeuneInviteAuthorizer,
    @Inject(ExplorationRepositoryToken)
    private readonly explorationRepository: Exploration.Repository,
    @Inject(ReferentielRomeRepositoryToken)
    private readonly referentielRomeRepository: ReferentielRome.Repository,
    @Inject(AlgoOrientationToken)
    private readonly algo: AlgoOrientation,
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

  async handle(
    command: DeciderPropositionOrientationCommand
  ): Promise<Result<DecisionPropositionOrientationQueryModel>> {
    const explorationLue = await this.recupererExploration(command)
    if (isFailure(explorationLue)) return explorationLue

    const maintenant = this.dateService.now()
    const result = Exploration.decider(
      explorationLue.data,
      command.idProposition,
      command.decision,
      maintenant
    )
    if (isFailure(result)) return result

    await this.explorationRepository.sauvegarderDecision(result.data)

    const explorationRelue = await this.recupererExploration(command)
    if (isFailure(explorationRelue)) return explorationRelue

    const explorationCloturee = await this.cloturerSiTerminee(
      explorationRelue.data,
      command,
      maintenant
    )
    if (isFailure(explorationCloturee)) return explorationCloturee

    return success({
      resultat: await this.toResultat(explorationCloturee.data)
    })
  }

  async monitor(): Promise<void> {
    return
  }

  private async recupererExploration(
    command: DeciderPropositionOrientationCommand
  ): Promise<Result<Exploration>> {
    const exploration = await this.explorationRepository.recupererDuJeune(
      command.idExploration,
      command.idJeune
    )
    if (!exploration) {
      return failure(new NonTrouveError('Exploration', command.idExploration))
    }
    return success(exploration)
  }

  private async cloturerSiTerminee(
    exploration: Exploration,
    command: DeciderPropositionOrientationCommand,
    maintenant: DateTime
  ): Promise<Result<Exploration>> {
    if (exploration.resultat || !Exploration.estTerminee(exploration)) {
      return success(exploration)
    }

    const retenues = this.algo.retenir(exploration.propositions)
    const explorationCloturee = Exploration.cloturer(
      exploration,
      retenues,
      maintenant
    )
    const resultatEcrit =
      await this.explorationRepository.sauvegarderResultat(explorationCloturee)
    if (resultatEcrit) return success(explorationCloturee)

    return this.recupererExploration(command)
  }

  private async toResultat(
    exploration: Exploration
  ): Promise<ResultatExplorationOrientationQueryModel | null> {
    if (!exploration.resultat) return null

    const { idsPropositions } = exploration.resultat
    const retenues = exploration.propositions.filter(({ id }) =>
      idsPropositions.includes(id)
    )
    const fiches = await this.referentielRomeRepository.recupererFiches(
      retenues.map(({ codeRome }) => codeRome)
    )
    return { metiers: toMetiersOrientationQueryModel(retenues, fiches) }
  }
}
