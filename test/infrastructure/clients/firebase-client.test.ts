import { ConfigService } from '@nestjs/config'
import { expect } from 'chai'
import { generateKeyPairSync } from 'crypto'
import { deleteApp, getApp } from 'firebase-admin/app'
import { FirebaseMessagingError, Messaging } from 'firebase-admin/messaging'
import * as sinon from 'sinon'
import { Configuration } from '../../../src/config/configuration'
import { Notification } from '../../../src/domain/notification'
import { FirebaseClient } from '../../../src/infrastructure/clients/firebase-client'

describe('FirebaseClient', () => {
  const message: Notification.Message = {
    token: 'token-fcm',
    notification: { title: 'Rappel action', body: '…' },
    data: { type: Notification.Type.DETAIL_ACTION, id: 'a-1' }
  }
  let send: sinon.SinonStub
  let client: FirebaseClient

  before(() => {
    // Compte de service au format réel, avec une clé générée pour le test.
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
    const configService = new ConfigService<Configuration, true>({
      firebase: {
        cleServiceAccount: JSON.stringify({
          project_id: 'projet-test',
          client_email: 'test@projet-test.iam.gserviceaccount.com',
          private_key: privateKey.export({ type: 'pkcs8', format: 'pem' })
        })
      }
    })
    client = new FirebaseClient(configService)
  })
  after(() => deleteApp(getApp()))

  beforeEach(() => {
    // Seul l'appel réseau à FCM est remplacé.
    const messaging = (client as unknown as { messaging: Messaging }).messaging
    send = sinon.stub(messaging, 'send')
  })
  afterEach(() => send.restore())

  it('envoie le message à FCM', async () => {
    send.resolves('projects/projet-test/messages/1')

    const resultat = await client.envoyer(message)

    expect(resultat).to.equal(Notification.ResultatEnvoi.ENVOYEE)
    sinon.assert.calledOnceWithExactly(send, message)
  })

  for (const code of [
    'registration-token-not-registered',
    'invalid-registration-token'
  ]) {
    it(`signale un token invalide (${code})`, async () => {
      send.rejects(erreurFcm(code))

      expect(await client.envoyer(message)).to.equal(
        Notification.ResultatEnvoi.TOKEN_INVALIDE
      )
    })
  }

  it('signale les autres erreurs', async () => {
    send.rejects(erreurFcm('internal-error'))

    expect(await client.envoyer(message)).to.equal(
      Notification.ResultatEnvoi.ERREUR
    )
  })
})

// FirebaseMessagingError n'est pas exporté avec un constructeur public.
function erreurFcm(code: string): FirebaseMessagingError {
  const erreur = Object.create(FirebaseMessagingError.prototype)
  Object.defineProperty(erreur, 'code', { value: `messaging/${code}` })
  return erreur
}
