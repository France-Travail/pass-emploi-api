import { Inject, Injectable } from '@nestjs/common'
import { NonTrouveError } from '../../building-blocks/domain-error'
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

export interface SupprimerActionCommand {
  idAction: string
}

@Injectable()
export class SupprimerActionCommandHandler extends CommandHandler<SupprimerActionCommand> {
  constructor(
    @Inject(ActionRepositoryToken)
    private readonly actionRepository: Action.Repository,
    private readonly actionAuthorizer: ActionAuthorizer
  ) {
    super('SupprimerActionCommandHandler')
  }

  protected authorize(
    command: SupprimerActionCommand,
    utilisateur: Utilisateur
  ): Promise<Result> {
    return this.actionAuthorizer.autoriserPourLAction(
      command.idAction,
      utilisateur
    )
  }

  protected async handle(command: SupprimerActionCommand): Promise<Result> {
    const action = await this.actionRepository.get(command.idAction)
    if (!action) return failure(new NonTrouveError('Action', command.idAction))

    const verification = Action.verifierQuePeutEtreSupprimee(action)
    if (isFailure(verification)) return verification

    await this.actionRepository.delete(action.id)
    return emptySuccess()
  }
}
