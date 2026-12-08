import { expect } from 'chai'
import * as sinon from 'sinon'
import { ActionAuthorizer } from '../../../src/application/authorizers/action.authorizer'
import {
  DroitsInsuffisantsError,
  NonTrouveError
} from '../../../src/building-blocks/domain-error'
import { emptySuccess, failure } from '../../../src/building-blocks/result'
import { Action } from '../../../src/domain/action'
import { Jeune } from '../../../src/domain/jeune'
import {
  uneAction,
  unJeune,
  unUtilisateurConseiller,
  unUtilisateurJeune
} from '../../fixtures'

describe('ActionAuthorizer', () => {
  let jeuneRepository: sinon.SinonStubbedInstance<Jeune.Repository>
  let actionRepository: sinon.SinonStubbedInstance<Action.Repository>
  let authorizer: ActionAuthorizer

  beforeEach(() => {
    jeuneRepository = {
      get: sinon.stub(),
      findAllByConseiller: sinon.stub(),
      save: sinon.stub()
    }
    actionRepository = {
      get: sinon.stub(),
      findAllByJeune: sinon.stub(),
      findAllOuvertesAvecEcheanceEntre: sinon.stub(),
      save: sinon.stub(),
      delete: sinon.stub()
    }
    jeuneRepository.get
      .withArgs('jeune-1')
      .resolves(unJeune({ id: 'jeune-1', idConseiller: 'conseiller-1' }))
    actionRepository.get
      .withArgs('action-1')
      .resolves(uneAction({ id: 'action-1', idJeune: 'jeune-1' }))
    authorizer = new ActionAuthorizer(jeuneRepository, actionRepository)
  })

  describe('autoriserPourLeJeune', () => {
    it('autorise le jeune sur ses propres actions', async () => {
      const result = await authorizer.autoriserPourLeJeune(
        'jeune-1',
        unUtilisateurJeune('jeune-1')
      )

      expect(result).to.deep.equal(emptySuccess())
    })

    it("refuse un jeune sur les actions d'un autre jeune", async () => {
      const result = await authorizer.autoriserPourLeJeune(
        'jeune-1',
        unUtilisateurJeune('jeune-2')
      )

      expect(result).to.deep.equal(failure(new DroitsInsuffisantsError()))
    })

    it('autorise le conseiller du jeune', async () => {
      const result = await authorizer.autoriserPourLeJeune(
        'jeune-1',
        unUtilisateurConseiller('conseiller-1')
      )

      expect(result).to.deep.equal(emptySuccess())
    })

    it('refuse un conseiller qui ne suit pas le jeune', async () => {
      const result = await authorizer.autoriserPourLeJeune(
        'jeune-1',
        unUtilisateurConseiller('conseiller-2')
      )

      expect(result).to.deep.equal(failure(new DroitsInsuffisantsError()))
    })

    it('refuse un conseiller sur un jeune inexistant', async () => {
      const result = await authorizer.autoriserPourLeJeune(
        'jeune-inconnu',
        unUtilisateurConseiller('conseiller-1')
      )

      expect(result).to.deep.equal(failure(new DroitsInsuffisantsError()))
    })
  })

  describe('autoriserPourLAction', () => {
    it("applique la règle du jeune propriétaire de l'action", async () => {
      const result = await authorizer.autoriserPourLAction(
        'action-1',
        unUtilisateurConseiller('conseiller-2')
      )

      expect(result).to.deep.equal(failure(new DroitsInsuffisantsError()))
    })

    it('renvoie non trouvé pour une action inexistante', async () => {
      const result = await authorizer.autoriserPourLAction(
        'action-inconnue',
        unUtilisateurJeune()
      )

      expect(result).to.deep.equal(
        failure(new NonTrouveError('Action', 'action-inconnue'))
      )
    })
  })
})
