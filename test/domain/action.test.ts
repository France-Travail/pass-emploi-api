import { expect } from 'chai'
import { MauvaiseCommandeError } from '../../src/building-blocks/domain-error'
import { failure, isSuccess } from '../../src/building-blocks/result'
import { Action } from '../../src/domain/action'
import { maintenant, uneAction, unUtilisateurJeune } from '../fixtures'

describe('Action', () => {
  describe('creer', () => {
    const infos: Action.InfosCreation = {
      id: 'action-1',
      idJeune: 'jeune-1',
      contenu: 'Mettre à jour mon CV',
      dateEcheance: maintenant.plus({ days: 3 }),
      createur: unUtilisateurJeune()
    }

    it('crée une action pas commencée', () => {
      const result = Action.creer(infos, maintenant)

      expect(result).to.deep.equal({
        _isSuccess: true,
        data: {
          ...infos,
          statut: Action.Statut.PAS_COMMENCEE,
          dateCreation: maintenant
        }
      })
    })

    it("accepte une échéance aujourd'hui", () => {
      const result = Action.creer(
        { ...infos, dateEcheance: maintenant.startOf('day') },
        maintenant
      )

      expect(isSuccess(result)).to.be.true
    })

    it('refuse un contenu vide', () => {
      const result = Action.creer({ ...infos, contenu: '  ' }, maintenant)

      expect(result).to.deep.equal(
        failure(new MauvaiseCommandeError('Le contenu est obligatoire'))
      )
    })

    it('refuse une échéance passée', () => {
      const result = Action.creer(
        { ...infos, dateEcheance: maintenant.minus({ days: 1 }) },
        maintenant
      )

      expect(result).to.deep.equal(
        failure(
          new MauvaiseCommandeError(
            "La date d'échéance ne peut pas être passée"
          )
        )
      )
    })
  })

  describe('modifier', () => {
    it('ne modifie que les champs fournis', () => {
      const action = uneAction({ description: "Avant l'atelier" })

      const result = Action.modifier(
        action,
        { contenu: 'Refaire mon CV' },
        maintenant
      )

      expect(result).to.deep.equal({
        _isSuccess: true,
        data: { ...action, contenu: 'Refaire mon CV', dateFinReelle: undefined }
      })
    })

    it("pose la date de fin réelle quand l'action est terminée", () => {
      const result = Action.modifier(
        uneAction(),
        { statut: Action.Statut.TERMINEE },
        maintenant
      )

      expect(isSuccess(result) && result.data.dateFinReelle).to.equal(
        maintenant
      )
    })

    it("retire la date de fin réelle quand l'action est rouverte", () => {
      const action = uneAction({
        statut: Action.Statut.TERMINEE,
        dateFinReelle: maintenant.minus({ days: 1 })
      })

      const result = Action.modifier(
        action,
        { statut: Action.Statut.EN_COURS },
        maintenant
      )

      expect(isSuccess(result) && result.data.dateFinReelle).to.be.undefined
    })
  })

  describe('verifierQuePeutEtreSupprimee', () => {
    it('refuse de supprimer une action terminée', () => {
      const result = Action.verifierQuePeutEtreSupprimee(
        uneAction({ statut: Action.Statut.TERMINEE })
      )

      expect(result).to.deep.equal(
        failure(
          new MauvaiseCommandeError(
            'Une action terminée ne peut pas être supprimée'
          )
        )
      )
    })

    it("autorise la suppression d'une action en cours", () => {
      const result = Action.verifierQuePeutEtreSupprimee(
        uneAction({ statut: Action.Statut.EN_COURS })
      )

      expect(isSuccess(result)).to.be.true
    })
  })

  describe('estARappeler', () => {
    it('rappelle les actions pas commencées ou en cours', () => {
      expect(
        Action.estARappeler(uneAction({ statut: Action.Statut.PAS_COMMENCEE }))
      ).to.be.true
      expect(Action.estARappeler(uneAction({ statut: Action.Statut.EN_COURS })))
        .to.be.true
    })

    it('ne rappelle pas les actions terminées ou annulées', () => {
      expect(Action.estARappeler(uneAction({ statut: Action.Statut.TERMINEE })))
        .to.be.false
      expect(Action.estARappeler(uneAction({ statut: Action.Statut.ANNULEE })))
        .to.be.false
    })
  })
})
