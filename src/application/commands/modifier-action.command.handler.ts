import { Inject, Injectable } from '@nestjs/common'
import { DateService } from '../../building-blocks/date.service'
import {
  MauvaiseCommandeError,
  NonTrouveError
} from '../../building-blocks/domain-error'
import { CommandHandler } from '../../building-blocks/handler'
import {
  emptySuccess,
  failure,
  isFailure,
  Result
} from '../../building-blocks/result'
import { Action, ActionRepositoryToken } from '../../domain/action'
import { Utilisateur } from '../../domain/utilisateur'
import { ActionAuthorizer } from '../authorizers/action.authorizer'

export interface ModifierActionCommand extends Action.Modifications {
  idAction: string
}

@Injectable()
export class ModifierActionCommandHandler extends CommandHandler<ModifierActionCommand> {
  constructor(
    @Inject(ActionRepositoryToken)
    private readonly actionRepository: Action.Repository,
    private readonly actionAuthorizer: ActionAuthorizer,
    private readonly dateService: DateService
  ) {
    super('ModifierActionCommandHandler')
  }

  protected authorize(
    command: ModifierActionCommand,
    utilisateur: Utilisateur
  ): Promise<Result> {
    return this.actionAuthorizer.autoriserPourLAction(
      command.idAction,
      utilisateur
    )
  }

  protected async handle(command: ModifierActionCommand): Promise<Result> {
    const action = await this.actionRepository.get(command.idAction)
    if (!action) return failure(new NonTrouveError('Action', command.idAction))

    const maintenant = this.dateService.now()
    if (
      command.dateEcheance &&
      command.dateEcheance < maintenant.startOf('day')
    ) {
      return failure(
        new MauvaiseCommandeError("La date d'échéance ne peut pas être passée")
      )
    }

    const { idAction: _idAction, ...modifications } = command
    const result = Action.modifier(action, modifications, maintenant)
    if (isFailure(result)) return result

    await this.actionRepository.save(result.data)
    return emptySuccess()
  }
}
