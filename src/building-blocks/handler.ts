import { Logger } from '@nestjs/common'
import { Utilisateur } from '../domain/utilisateur'
import { isFailure, Result } from './result'

abstract class Handler<Input, Data> {
  protected readonly logger: Logger

  constructor(name: string) {
    this.logger = new Logger(name)
  }

  async execute(input: Input, utilisateur: Utilisateur): Promise<Result<Data>> {
    const autorisation = await this.authorize(input, utilisateur)
    if (isFailure(autorisation)) {
      this.logger.warn(autorisation.error.message)
      return autorisation
    }
    return this.handle(input, utilisateur)
  }

  protected abstract authorize(
    input: Input,
    utilisateur: Utilisateur
  ): Promise<Result>

  protected abstract handle(
    input: Input,
    utilisateur: Utilisateur
  ): Promise<Result<Data>>
}

export abstract class CommandHandler<Command, Data = void> extends Handler<
  Command,
  Data
> {}

export abstract class QueryHandler<Query, Data> extends Handler<Query, Data> {}
