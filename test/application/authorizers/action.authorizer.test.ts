import { expect } from 'chai'
import { ActionAuthorizer } from '../../../src/application/authorizers/action.authorizer'
import {
  DroitsInsuffisantsError,
  NonTrouveError
} from '../../../src/building-blocks/domain-error'
import { emptySuccess, failure } from '../../../src/building-blocks/result'
import {
  ActionMemoryRepository,
  JeuneMemoryRepository
} from '../../../src/infrastructure/repositories/memory.repositories'
import {
  uneAction,
  unJeune,
  unUtilisateurConseiller,
  unUtilisateurJeune
} from '../../fixtures'

describe('ActionAuthorizer', () => {
  const authorizer = new ActionAuthorizer(
    new JeuneMemoryRepository([
      unJeune({ id: 'jeune-1', idConseiller: 'conseiller-1' })
    ]),
    new ActionMemoryRepository([
      uneAction({ id: 'action-1', idJeune: 'jeune-1' })
    ])
  )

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
