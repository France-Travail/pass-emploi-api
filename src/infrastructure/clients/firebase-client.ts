import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { App, cert, initializeApp } from 'firebase-admin/app'
import {
  FirebaseMessagingError,
  getMessaging,
  Messaging
} from 'firebase-admin/messaging'
import { Configuration } from '../../config/configuration'
import { Notification } from '../../domain/notification'

// Codes FCM signifiant que le token ne désigne plus aucun appareil.
const CODES_TOKEN_INVALIDE = [
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token'
]

@Injectable()
export class FirebaseClient implements Notification.Service {
  private readonly logger = new Logger('FirebaseClient')
  private readonly messaging: Messaging

  constructor(configService: ConfigService<Configuration, true>) {
    const app: App = initializeApp({
      credential: cert(
        JSON.parse(
          configService.get('firebase.cleServiceAccount', { infer: true })
        )
      )
    })
    this.messaging = getMessaging(app)
  }

  async envoyer(
    message: Notification.Message
  ): Promise<Notification.ResultatEnvoi> {
    try {
      await this.messaging.send(message)
      return Notification.ResultatEnvoi.ENVOYEE
    } catch (e) {
      const code = e instanceof FirebaseMessagingError ? e.code : undefined
      if (code && CODES_TOKEN_INVALIDE.includes(code)) {
        this.logger.warn(`Token FCM invalide (${code})`)
        return Notification.ResultatEnvoi.TOKEN_INVALIDE
      }
      this.logger.error(
        `Envoi FCM en échec (${code ?? 'erreur inattendue'})`,
        e instanceof Error ? e.stack : String(e)
      )
      return Notification.ResultatEnvoi.ERREUR
    }
  }
}
