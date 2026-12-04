import { Inject, Injectable } from '@nestjs/common'
import { NonTrouveError } from '../../building-blocks/domain-error'
import { QueryHandler } from '../../building-blocks/handler'
import { failure, Result, success } from '../../building-blocks/result'
import { Action, ActionRepositoryToken } from '../../domain/action'
import { Utilisateur } from '../../domain/utilisateur'
import { ActionAuthorizer } from '../authorizers/action.authorizer'
import {
  ActionQueryModel,
  toActionQueryModel
} from './query-models/action.query-model'

export interface GetActionQuery {
  idAction: string
}

@Injectable()
export class GetActionQueryHandler extends QueryHandler<
  GetActionQuery,
  ActionQueryModel
> {
  constructor(
    @Inject(ActionRepositoryToken)
    private readonly actionRepository: Action.Repository,
    private readonly actionAuthorizer: ActionAuthorizer
  ) {
    super('GetActionQueryHandler')
  }

  protected authorize(
    query: GetActionQuery,
    utilisateur: Utilisateur
  ): Promise<Result> {
    return this.actionAuthorizer.autoriserPourLAction(
      query.idAction,
      utilisateur
    )
  }

  protected async handle(
    query: GetActionQuery
  ): Promise<Result<ActionQueryModel>> {
    const action = await this.actionRepository.get(query.idAction)
    if (!action) return failure(new NonTrouveError('Action', query.idAction))
    return success(toActionQueryModel(action))
  }
}
