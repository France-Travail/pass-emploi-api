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
    const exploration = await this.explorationRepository.recupererDuJeune(
      command.idExploration,
      command.idJeune
    )
    if (!exploration) {
      return failure(new NonTrouveError('Exploration', command.idExploration))
    }

    const maintenant = this.dateService.now()
    const result = Exploration.decider(
      exploration,
      command.idProposition,
      command.decision,
      maintenant
    )
    if (isFailure(result)) return result

    await this.explorationRepository.sauvegarderDecision(result.data)

    const explorationDecidee = {
      ...exploration,
      propositions: exploration.propositions.map(proposition =>
        proposition.id === result.data.id ? result.data : proposition
      )
    }
    const explorationCloturee = await this.cloturerSiTerminee(
      explorationDecidee,
      maintenant
    )
    return success({
      resultat: await this.toResultat(explorationCloturee)
    })
  }

  async monitor(): Promise<void> {
    return
  }

  private async cloturerSiTerminee(
    exploration: Exploration,
    maintenant: DateTime
  ): Promise<Exploration> {
    if (exploration.resultat || !Exploration.estTerminee(exploration)) {
      return exploration
    }

    const retenues = this.algo.retenir(exploration.propositions)
    const explorationCloturee = Exploration.cloturer(
      exploration,
      retenues,
      maintenant
    )
    await this.explorationRepository.sauvegarderResultat(explorationCloturee)
    return explorationCloturee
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
