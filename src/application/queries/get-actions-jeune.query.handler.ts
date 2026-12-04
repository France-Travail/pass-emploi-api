import { Inject, Injectable } from '@nestjs/common'
import { QueryHandler } from '../../building-blocks/handler'
import { Result, success } from '../../building-blocks/result'
import { Action, ActionRepositoryToken } from '../../domain/action'
import { Utilisateur } from '../../domain/utilisateur'
import { ActionAuthorizer } from '../authorizers/action.authorizer'
import {
  ActionQueryModel,
  toActionQueryModel
} from './query-models/action.query-model'

export interface GetActionsJeuneQuery {
  idJeune: string
}

@Injectable()
export class GetActionsJeuneQueryHandler extends QueryHandler<
  GetActionsJeuneQuery,
  ActionQueryModel[]
> {
  constructor(
    @Inject(ActionRepositoryToken)
    private readonly actionRepository: Action.Repository,
    private readonly actionAuthorizer: ActionAuthorizer
  ) {
    super('GetActionsJeuneQueryHandler')
  }

  protected authorize(
    query: GetActionsJeuneQuery,
    utilisateur: Utilisateur
  ): Promise<Result> {
    return this.actionAuthorizer.autoriserPourLeJeune(
      query.idJeune,
      utilisateur
    )
  }

  protected async handle(
    query: GetActionsJeuneQuery
  ): Promise<Result<ActionQueryModel[]>> {
    const actions = await this.actionRepository.findAllByJeune(query.idJeune)
    return success(
      actions
        .sort((a, b) => a.dateEcheance.toMillis() - b.dateEcheance.toMillis())
        .map(toActionQueryModel)
    )
  }
}
