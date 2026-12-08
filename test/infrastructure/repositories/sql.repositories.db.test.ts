import { expect } from 'chai'
import { Action } from '../../../src/domain/action'
import { ActionSqlRepository } from '../../../src/infrastructure/repositories/action-sql.repository.db'
import { JeuneSqlRepository } from '../../../src/infrastructure/repositories/jeune-sql.repository.db'
import { ConseillerSqlModel } from '../../../src/infrastructure/sequelize/models/conseiller.sql-model'
import { maintenant, uneAction, unJeune } from '../../fixtures'
import { getDatabase } from '../../utils/database'

describe('Repositories SQL', () => {
  const database = getDatabase()
  const actionRepository = new ActionSqlRepository(database)
  const jeuneRepository = new JeuneSqlRepository(database)

  beforeEach(async () => {
    await ConseillerSqlModel.bulkCreate([
      { id: 'conseiller-1', prenom: 'Nils', nom: 'Tavernier' },
      { id: 'conseiller-2', prenom: 'Albert', nom: 'Durant' }
    ])
    await jeuneRepository.save(unJeune({ id: 'jeune-1', nom: 'Girac' }))
    await jeuneRepository.save(
      unJeune({ id: 'jeune-2', nom: 'Martin', prenom: 'Lucie' })
    )
    await jeuneRepository.save(
      unJeune({ id: 'jeune-3', idConseiller: 'conseiller-2' })
    )
  })

  describe('JeuneSqlRepository', () => {
    it('relit un jeune avec son token push', async () => {
      const jeune = unJeune({
        pushNotificationToken: 'token-fcm',
        dateDerniereActualisationToken: maintenant
      })
      await jeuneRepository.save(jeune)

      const relu = await jeuneRepository.get('jeune-1')

      expect(relu?.pushNotificationToken).to.equal('token-fcm')
      expect(relu?.dateDerniereActualisationToken?.toMillis()).to.equal(
        maintenant.toMillis()
      )
    })

    it('efface le token push', async () => {
      await jeuneRepository.save(unJeune({ pushNotificationToken: 'token' }))
      await jeuneRepository.save(unJeune())

      const relu = await jeuneRepository.get('jeune-1')

      expect(relu?.pushNotificationToken).to.be.undefined
    })

    it("liste le portefeuille d'un conseiller", async () => {
      const jeunes = await jeuneRepository.findAllByConseiller('conseiller-1')

      expect(jeunes.map(j => j.id)).to.deep.equal(['jeune-1', 'jeune-2'])
    })
  })

  describe('ActionSqlRepository', () => {
    it('enregistre, relit, met à jour puis supprime une action', async () => {
      const action = uneAction({ description: "Pour l'atelier" })

      await actionRepository.save(action)
      const relue = await actionRepository.get(action.id)
      expect(relue).to.deep.equal({ ...action, dateFinReelle: undefined })
      expect(relue?.dateEcheance.zoneName).to.equal('Europe/Paris')

      const terminee = {
        ...action,
        statut: Action.Statut.TERMINEE,
        dateFinReelle: maintenant
      }
      await actionRepository.save(terminee)
      expect(await actionRepository.get(action.id)).to.deep.equal(terminee)

      await actionRepository.delete(action.id)
      expect(await actionRepository.get(action.id)).to.be.undefined
    })

    it("liste les actions d'un jeune triées par échéance", async () => {
      await actionRepository.save(
        uneAction({
          id: '6f1c2d3e-0000-4000-8000-00000000000b',
          dateEcheance: maintenant.plus({ days: 5 })
        })
      )
      await actionRepository.save(
        uneAction({
          id: '6f1c2d3e-0000-4000-8000-00000000000a',
          dateEcheance: maintenant.plus({ days: 1 })
        })
      )
      await actionRepository.save(
        uneAction({
          id: '6f1c2d3e-0000-4000-8000-00000000000c',
          idJeune: 'jeune-2'
        })
      )

      const actions = await actionRepository.findAllByJeune('jeune-1')

      expect(actions.map(a => a.id)).to.deep.equal([
        '6f1c2d3e-0000-4000-8000-00000000000a',
        '6f1c2d3e-0000-4000-8000-00000000000b'
      ])
    })

    it("ne renvoie que les actions ouvertes dans l'intervalle d'échéance", async () => {
      const demain = maintenant.plus({ days: 1 })
      const id = (n: number): string =>
        `6f1c2d3e-0000-4000-8000-00000000000${n}`
      await actionRepository.save(
        uneAction({ id: id(1), dateEcheance: demain.startOf('day') })
      )
      await actionRepository.save(
        uneAction({
          id: id(2),
          statut: Action.Statut.EN_COURS,
          dateEcheance: demain.endOf('day')
        })
      )
      await actionRepository.save(
        uneAction({
          id: id(3),
          statut: Action.Statut.TERMINEE,
          dateEcheance: demain
        })
      )
      await actionRepository.save(
        uneAction({
          id: id(4),
          statut: Action.Statut.ANNULEE,
          dateEcheance: demain
        })
      )
      await actionRepository.save(
        uneAction({
          id: id(5),
          dateEcheance: demain.plus({ days: 1 }).startOf('day')
        })
      )
      await actionRepository.save(
        uneAction({
          id: id(6),
          dateEcheance: demain.startOf('day').minus({ milliseconds: 1 })
        })
      )

      const actions = await actionRepository.findAllOuvertesAvecEcheanceEntre(
        demain.startOf('day'),
        demain.endOf('day')
      )

      expect(actions.map(a => a.id).sort()).to.deep.equal([id(1), id(2)])
    })
  })
})
