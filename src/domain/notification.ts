import { TokenMessage } from 'firebase-admin/messaging'
import { Action } from './action'

export const NotificationServiceToken = 'Notification.Service'

export namespace Notification {
  export enum Type {
    // L'app mobile ouvre le détail de l'action au clic sur la notification.
    DETAIL_ACTION = 'DETAIL_ACTION'
  }

  export type Message = TokenMessage

  export enum ResultatEnvoi {
    ENVOYEE = 'ENVOYEE',
    TOKEN_INVALIDE = 'TOKEN_INVALIDE',
    ERREUR = 'ERREUR'
  }

  export interface Service {
    envoyer(message: Message): Promise<ResultatEnvoi>
  }

  export function creerRappelAction(token: string, action: Action): Message {
    return {
      token,
      notification: {
        title: 'Rappel action',
        body: `« ${action.contenu} » arrive à échéance demain`
      },
      data: { type: Type.DETAIL_ACTION, id: action.id }
    }
  }
}
