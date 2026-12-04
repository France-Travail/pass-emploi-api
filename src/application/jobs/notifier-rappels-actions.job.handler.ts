import { Inject, Injectable, Logger } from '@nestjs/common'
import { DateService } from '../../building-blocks/date.service'
import { Action, ActionRepositoryToken } from '../../domain/action'
import { Jeune, JeuneRepositoryToken } from '../../domain/jeune'
import {
  Notification,
  NotificationServiceToken
} from '../../domain/notification'

export interface RapportRappelsActions {
  nbActionsARappeler: number
  nbRappelsEnvoyes: number
  nbErreurs: number
}

// Job du worker : la veille de l'échéance, rappelle au jeune chaque action encore ouverte.
// Le déclenchement (cron) est en infrastructure : ce handler ne sait pas quand il tourne.
@Injectable()
export class NotifierRappelsActionsJobHandler {
  private readonly logger = new Logger('NotifierRappelsActionsJobHandler')

  constructor(
    @Inject(ActionRepositoryToken)
    private readonly actionRepository: Action.Repository,
    @Inject(JeuneRepositoryToken)
    private readonly jeuneRepository: Jeune.Repository,
    @Inject(NotificationServiceToken)
    private readonly notificationService: Notification.Service,
    private readonly dateService: DateService
  ) {}

  async handle(): Promise<RapportRappelsActions> {
    const demain = this.dateService.now().plus({ days: 1 })
    const actionsAEcheanceDemain =
      await this.actionRepository.findAllAvecEcheanceEntre(
        demain.startOf('day'),
        demain.endOf('day')
      )
    const actionsARappeler = actionsAEcheanceDemain.filter(Action.estARappeler)

    let nbRappelsEnvoyes = 0
    let nbErreurs = 0
    for (const action of actionsARappeler) {
      // Un échec d'envoi n'interrompt pas le lot : les autres jeunes sont quand même notifiés.
      try {
        const jeune = await this.jeuneRepository.get(action.idJeune)
        if (!jeune) throw new Error(`Jeune ${action.idJeune} introuvable`)
        await this.notificationService.envoyerRappelAction(jeune, action)
        nbRappelsEnvoyes++
      } catch (e) {
        nbErreurs++
        this.logger.error(
          `Rappel de l'action ${action.id} en échec`,
          e instanceof Error ? e.stack : String(e)
        )
      }
    }

    const rapport = {
      nbActionsARappeler: actionsARappeler.length,
      nbRappelsEnvoyes,
      nbErreurs
    }
    this.logger.log(rapport)
    return rapport
  }
}
