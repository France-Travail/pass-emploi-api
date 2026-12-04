import { expect } from 'chai'
import * as sinon from 'sinon'
import { NotifierRappelsActionsJobHandler } from '../../../src/application/jobs/notifier-rappels-actions.job.handler'
import { Action } from '../../../src/domain/action'
import { Notification } from '../../../src/domain/notification'
import {
  ActionMemoryRepository,
  JeuneMemoryRepository
} from '../../../src/infrastructure/repositories/memory.repositories'
import { dateServiceFige, maintenant, uneAction, unJeune } from '../../fixtures'

describe('NotifierRappelsActionsJobHandler', () => {
  const demain = maintenant.plus({ days: 1 })
  const kenji = unJeune({ id: 'jeune-1' })
  const lucie = unJeune({ id: 'jeune-2', prenom: 'Lucie' })

  let notificationService: sinon.SinonStubbedInstance<Notification.Service>

  beforeEach(() => {
    notificationService = {
      envoyerRappelAction: sinon
        .stub<Parameters<Notification.Service['envoyerRappelAction']>>()
        .resolves()
    }
  })

  function construireJobHandler(
    actions: Action[]
  ): NotifierRappelsActionsJobHandler {
    return new NotifierRappelsActionsJobHandler(
      new ActionMemoryRepository(actions),
      new JeuneMemoryRepository([kenji, lucie]),
      notificationService,
      dateServiceFige()
    )
  }

  it("rappelle les actions ouvertes à échéance demain, quelle que soit l'heure", async () => {
    const debutDeJournee = uneAction({
      id: 'a-1',
      dateEcheance: demain.startOf('day')
    })
    const finDeJournee = uneAction({
      id: 'a-2',
      idJeune: 'jeune-2',
      statut: Action.Statut.EN_COURS,
      dateEcheance: demain.endOf('day')
    })
    const jobHandler = construireJobHandler([debutDeJournee, finDeJournee])

    const rapport = await jobHandler.handle()

    expect(rapport).to.deep.equal({
      nbActionsARappeler: 2,
      nbRappelsEnvoyes: 2,
      nbErreurs: 0
    })
    sinon.assert.calledWithExactly(
      notificationService.envoyerRappelAction,
      kenji,
      debutDeJournee
    )
    sinon.assert.calledWithExactly(
      notificationService.envoyerRappelAction,
      lucie,
      finDeJournee
    )
  })

  it("ne rappelle ni les actions closes ni celles d'un autre jour", async () => {
    const jobHandler = construireJobHandler([
      uneAction({ id: 'terminee', statut: Action.Statut.TERMINEE }),
      uneAction({ id: 'annulee', statut: Action.Statut.ANNULEE }),
      uneAction({ id: 'aujourdhui', dateEcheance: maintenant }),
      uneAction({
        id: 'apres-demain',
        dateEcheance: maintenant.plus({ days: 2 })
      })
    ])

    const rapport = await jobHandler.handle()

    expect(rapport.nbActionsARappeler).to.equal(0)
    sinon.assert.notCalled(notificationService.envoyerRappelAction)
  })

  it('continue le lot quand un envoi échoue', async () => {
    notificationService.envoyerRappelAction
      .onFirstCall()
      .rejects(new Error('FCM indisponible'))
    const jobHandler = construireJobHandler([
      uneAction({ id: 'a-1' }),
      uneAction({ id: 'a-2', idJeune: 'jeune-2' })
    ])

    const rapport = await jobHandler.handle()

    expect(rapport).to.deep.equal({
      nbActionsARappeler: 2,
      nbRappelsEnvoyes: 1,
      nbErreurs: 1
    })
  })
})
