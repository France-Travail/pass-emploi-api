import { Inject, Injectable } from '@nestjs/common'
import { randomUUID } from 'crypto'
import { DateTime } from 'luxon'
import { DateService } from '../../building-blocks/date.service'
import { CommandHandler } from '../../building-blocks/handler'
import { isFailure, Result, success } from '../../building-blocks/result'
import { Action, ActionRepositoryToken } from '../../domain/action'
import { Utilisateur } from '../../domain/utilisateur'
import { ActionAuthorizer } from '../authorizers/action.authorizer'

export interface CreerActionCommand {
  idJeune: string
  contenu: string
  description?: string
  dateEcheance: DateTime
}

@Injectable()
export class CreerActionCommandHandler extends CommandHandler<
  CreerActionCommand,
  { id: string }
> {
  constructor(
    @Inject(ActionRepositoryToken)
    private readonly actionRepository: Action.Repository,
    private readonly actionAuthorizer: ActionAuthorizer,
    private readonly dateService: DateService
  ) {
    super('CreerActionCommandHandler')
  }

  protected authorize(
    command: CreerActionCommand,
    utilisateur: Utilisateur
  ): Promise<Result> {
    return this.actionAuthorizer.autoriserPourLeJeune(
      command.idJeune,
      utilisateur
    )
  }

  protected async handle(
    command: CreerActionCommand,
    utilisateur: Utilisateur
  ): Promise<Result<{ id: string }>> {
    const result = Action.creer(
      {
        id: randomUUID(),
        ...command,
        createur: { id: utilisateur.id, type: utilisateur.type }
      },
      this.dateService.now()
    )
    if (isFailure(result)) return result

    await this.actionRepository.save(result.data)
    return success({ id: result.data.id })
  }
}
