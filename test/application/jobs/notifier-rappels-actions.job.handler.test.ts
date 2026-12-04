import { expect } from 'chai'
import * as sinon from 'sinon'
import { NotifierRappelsActionsJobHandler } from '../../../src/application/jobs/notifier-rappels-actions.job.handler'
import { Action } from '../../../src/domain/action'
import { Jeune } from '../../../src/domain/jeune'
import { Notification } from '../../../src/domain/notification'
import { dateServiceFige, maintenant, uneAction, unJeune } from '../../fixtures'

describe('NotifierRappelsActionsJobHandler', () => {
  const demain = maintenant.plus({ days: 1 })
  const kenji = unJeune({ id: 'jeune-1', pushNotificationToken: 'token-kenji' })
  const lucie = unJeune({ id: 'jeune-2', pushNotificationToken: 'token-lucie' })
  const paulSansToken = unJeune({ id: 'jeune-3' })
  const actionKenji = uneAction({ id: 'a-1', idJeune: 'jeune-1' })
  const actionLucie = uneAction({ id: 'a-2', idJeune: 'jeune-2' })

  let actionRepository: sinon.SinonStubbedInstance<Action.Repository>
  let jeuneRepository: sinon.SinonStubbedInstance<Jeune.Repository>
  let notificationService: sinon.SinonStubbedInstance<Notification.Service>
  let jobHandler: NotifierRappelsActionsJobHandler

  beforeEach(() => {
    actionRepository = {
      get: sinon.stub(),
      findAllByJeune: sinon.stub(),
      findAllOuvertesAvecEcheanceEntre: sinon.stub(),
      save: sinon.stub(),
      delete: sinon.stub()
    }
    jeuneRepository = {
      get: sinon.stub(),
      findAllByConseiller: sinon.stub(),
      save: sinon.stub<[Jeune]>().resolves()
    }
    for (const jeune of [kenji, lucie, paulSansToken]) {
      jeuneRepository.get.withArgs(jeune.id).resolves(jeune)
    }
    notificationService = {
      envoyer: sinon
        .stub<[Notification.Message]>()
        .resolves(Notification.ResultatEnvoi.ENVOYEE)
    }
    jobHandler = new NotifierRappelsActionsJobHandler(
      actionRepository,
      jeuneRepository,
      notificationService,
      dateServiceFige()
    )
  })

  it('cherche les actions ouvertes sur toute la journée de demain', async () => {
    actionRepository.findAllOuvertesAvecEcheanceEntre.resolves([])

    await jobHandler.handle()

    sinon.assert.calledOnceWithExactly(
      actionRepository.findAllOuvertesAvecEcheanceEntre,
      demain.startOf('day'),
      demain.endOf('day')
    )
  })

  it('envoie une push FCM par action au token du jeune', async () => {
    actionRepository.findAllOuvertesAvecEcheanceEntre.resolves([
      actionKenji,
      actionLucie
    ])

    const rapport = await jobHandler.handle()

    expect(rapport).to.deep.equal({
      nbActionsARappeler: 2,
      nbRappelsEnvoyes: 2,
      nbJeunesSansToken: 0,
      nbTokensInvalides: 0,
      nbErreurs: 0
    })
    sinon.assert.calledWithExactly(notificationService.envoyer, {
      token: 'token-kenji',
      notification: {
        title: 'Rappel action',
        body: '« Mettre à jour mon CV » arrive à échéance demain'
      },
      data: { type: Notification.Type.DETAIL_ACTION, id: 'a-1' }
    })
  })

  it('ignore les jeunes sans token push', async () => {
    actionRepository.findAllOuvertesAvecEcheanceEntre.resolves([
      uneAction({ idJeune: 'jeune-3' })
    ])

    const rapport = await jobHandler.handle()

    expect(rapport.nbJeunesSansToken).to.equal(1)
    sinon.assert.notCalled(notificationService.envoyer)
  })

  it("oublie le token d'un jeune quand Firebase le déclare invalide", async () => {
    actionRepository.findAllOuvertesAvecEcheanceEntre.resolves([actionKenji])
    notificationService.envoyer.resolves(
      Notification.ResultatEnvoi.TOKEN_INVALIDE
    )

    const rapport = await jobHandler.handle()

    expect(rapport.nbTokensInvalides).to.equal(1)
    sinon.assert.calledOnceWithExactly(
      jeuneRepository.save,
      Jeune.supprimerPushToken(kenji)
    )
  })

  it('continue le lot quand un rappel échoue', async () => {
    actionRepository.findAllOuvertesAvecEcheanceEntre.resolves([
      actionKenji,
      actionLucie
    ])
    notificationService.envoyer
      .onFirstCall()
      .rejects(new Error('Firebase indisponible'))

    const rapport = await jobHandler.handle()

    expect(rapport).to.include({ nbRappelsEnvoyes: 1, nbErreurs: 1 })
  })
})
