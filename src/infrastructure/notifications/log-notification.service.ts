import { Injectable, Logger } from '@nestjs/common'
import { Action } from '../../domain/action'
import { Jeune } from '../../domain/jeune'
import { Notification } from '../../domain/notification'

// Adapter de démo : trace la push au lieu de l'envoyer (la vraie API passe par Firebase).
@Injectable()
export class LogNotificationService implements Notification.Service {
  private readonly logger = new Logger('Notification')

  async envoyerRappelAction(jeune: Jeune, action: Action): Promise<void> {
    this.logger.log(
      `Push à ${jeune.prenom} (${jeune.id}) : « ${action.contenu} » est à réaliser pour demain`
    )
  }
}
