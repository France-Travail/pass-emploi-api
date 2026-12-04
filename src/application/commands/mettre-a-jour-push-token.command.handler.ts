import { Inject, Injectable } from '@nestjs/common'
import { DateService } from '../../building-blocks/date.service'
import {
  DroitsInsuffisantsError,
  NonTrouveError
} from '../../building-blocks/domain-error'
import { CommandHandler } from '../../building-blocks/handler'
import { emptySuccess, failure, Result } from '../../building-blocks/result'
import { Jeune, JeuneRepositoryToken } from '../../domain/jeune'
import { Utilisateur } from '../../domain/utilisateur'

export interface MettreAJourPushTokenCommand {
  idJeune: string
  token: string
}

// L'app mobile transmet le token FCM de l'appareil à chaque connexion.
@Injectable()
export class MettreAJourPushTokenCommandHandler extends CommandHandler<MettreAJourPushTokenCommand> {
  constructor(
    @Inject(JeuneRepositoryToken)
    private readonly jeuneRepository: Jeune.Repository,
    private readonly dateService: DateService
  ) {
    super('MettreAJourPushTokenCommandHandler')
  }

  // Seul le jeune lui-même enregistre le token de son appareil.
  protected async authorize(
    command: MettreAJourPushTokenCommand,
    utilisateur: Utilisateur
  ): Promise<Result> {
    return utilisateur.type === Utilisateur.Type.JEUNE &&
      utilisateur.id === command.idJeune
      ? emptySuccess()
      : failure(new DroitsInsuffisantsError())
  }

  protected async handle(
    command: MettreAJourPushTokenCommand
  ): Promise<Result> {
    const jeune = await this.jeuneRepository.get(command.idJeune)
    if (!jeune) return failure(new NonTrouveError('Jeune', command.idJeune))

    await this.jeuneRepository.save(
      Jeune.mettreAJourPushToken(jeune, command.token, this.dateService.now())
    )
    return emptySuccess()
  }
}
