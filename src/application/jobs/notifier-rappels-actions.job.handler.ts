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
  nbJeunesSansToken: number
  nbTokensInvalides: number
  nbErreurs: number
}

// Job du worker : la veille de l'échéance, rappelle au jeune chaque action encore ouverte.
// Le déclenchement (cron Bull) est en infrastructure : ce handler ne sait pas quand il tourne.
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
    const actions =
      await this.actionRepository.findAllOuvertesAvecEcheanceEntre(
        demain.startOf('day'),
        demain.endOf('day')
      )

    const rapport: RapportRappelsActions = {
      nbActionsARappeler: actions.length,
      nbRappelsEnvoyes: 0,
      nbJeunesSansToken: 0,
      nbTokensInvalides: 0,
      nbErreurs: 0
    }
    for (const action of actions) {
      // Un échec n'interrompt pas le lot : les autres jeunes sont quand même notifiés.
      try {
        await this.rappeler(action, rapport)
      } catch (e) {
        rapport.nbErreurs++
        this.logger.error(
          `Rappel de l'action ${action.id} en échec`,
          e instanceof Error ? e.stack : String(e)
        )
      }
    }

    this.logger.log(rapport)
    return rapport
  }

  private async rappeler(
    action: Action,
    rapport: RapportRappelsActions
  ): Promise<void> {
    const jeune = await this.jeuneRepository.get(action.idJeune)
    if (!jeune?.pushNotificationToken) {
      rapport.nbJeunesSansToken++
      return
    }

    const resultat = await this.notificationService.envoyer(
      Notification.creerRappelAction(jeune.pushNotificationToken, action)
    )
    switch (resultat) {
      case Notification.ResultatEnvoi.ENVOYEE:
        rapport.nbRappelsEnvoyes++
        break
      case Notification.ResultatEnvoi.TOKEN_INVALIDE:
        rapport.nbTokensInvalides++
        await this.jeuneRepository.save(Jeune.supprimerPushToken(jeune))
        break
      case Notification.ResultatEnvoi.ERREUR:
        rapport.nbErreurs++
        break
    }
  }
}
