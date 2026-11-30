import { Injectable } from '@nestjs/common'
import { Command } from '../../../building-blocks/types/command'
import { CommandHandler } from '../../../building-blocks/types/command-handler'
import { MauvaiseCommandeError } from '../../../building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  isFailure,
  Result
} from '../../../building-blocks/types/result'
import {
  DesarchivageJeuneQueryModel,
  DesarchivageJeuneService
} from './desarchivage-jeune.service.db'

export interface DesarchiverJeuneCommand extends Command {
  idArchive: number
  idConseiller?: string
  idJeuneRecree?: string
}

@Injectable()
export class DesarchiverJeuneCommandHandler extends CommandHandler<
  DesarchiverJeuneCommand,
  DesarchivageJeuneQueryModel
> {
  constructor(private readonly desarchivageService: DesarchivageJeuneService) {
    super('DesarchiverJeuneCommandHandler')
  }

  async authorize(): Promise<Result> {
    return emptySuccess()
  }

  async monitor(): Promise<void> {
    return
  }

  async handle(
    command: DesarchiverJeuneCommand
  ): Promise<Result<DesarchivageJeuneQueryModel>> {
    if (command.idConseiller && command.idJeuneRecree) {
      return failure(
        new MauvaiseCommandeError(
          'Renseigner idConseiller ou idJeuneRecree, pas les deux : le compte recréé garde son conseiller'
        )
      )
    }
    if (command.idJeuneRecree) {
      return this.desarchivageService.fusionnerAvecLeCompte(
        command.idArchive,
        command.idJeuneRecree
      )
    }
    if (!command.idConseiller) {
      return failure(
        new MauvaiseCommandeError(
          'Renseigner idConseiller pour recréer le jeune, ou idJeuneRecree pour fusionner avec un compte existant'
        )
      )
    }

    const horsMigrationResult =
      await this.desarchivageService.verifierHorsMigration(command.idConseiller)
    if (isFailure(horsMigrationResult)) {
      return horsMigrationResult
    }
    return this.desarchivageService.desarchiver(
      command.idArchive,
      command.idConseiller,
      { accepterArchiveSansEmail: true }
    )
  }
}
