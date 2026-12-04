import { Action } from './action'
import { Jeune } from './jeune'

export const NotificationServiceToken = 'Notification.Service'

export namespace Notification {
  // Port vers le service d'envoi de push (dans la vraie API : Firebase Cloud Messaging).
  export interface Service {
    envoyerRappelAction(jeune: Jeune, action: Action): Promise<void>
  }
}
