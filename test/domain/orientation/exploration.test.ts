import { DateTime } from 'luxon'
import {
  MauvaiseCommandeError,
  NonTrouveError
} from '../../../src/building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  success
} from '../../../src/building-blocks/types/result'
import { AlgoOrientation } from '../../../src/domain/orientation/algo-orientation'
import { Exploration } from '../../../src/domain/orientation/exploration'
import { DateService } from '../../../src/utils/date-service'
import { IdService } from '../../../src/utils/id-service'
import { unProfilInvite } from '../../fixtures/profil.fixture'
import { expect, sinon, StubbedClass, stubClass } from '../../utils'

describe('Exploration', () => {
  const maintenant = DateTime.fromISO('2026-12-22T10:00:00Z')

  function uneExplorationDe(
    decisions: Array<Exploration.Decision | undefined>
  ): Exploration {
    return {
      id: 'exploration-1',
      idJeune: 'jeune-1',
      profil: unProfilInvite(),
      versionAlgo: 'v0',
      nbCandidates: decisions.length,
      entrees: { codesCentreInteret: ['27', '14', '17'] },
      dateCreation: maintenant.minus({ minutes: 5 }),
      propositions: decisions.map((decision, index) => ({
        id: `proposition-${index + 1}`,
        ordre: index + 1,
        codeRome: `A${String(index).padStart(4, '0')}`,
        dateMajFiche: maintenant.minus({ days: 1 }),
        raisons: ['27'],
        decision,
        dateDecision: decision ? maintenant.minus({ minutes: 1 }) : undefined
      }))
    }
  }

  describe('validerEntrees', () => {
    it("accepte au moins 3 centres d'intérêt distincts et connus", () => {
      expect(
        Exploration.validerEntrees({ codesCentreInteret: ['27', '14', '17'] })
      ).to.deep.equal(emptySuccess())
    })

    it("refuse moins de 3 centres d'intérêt", () => {
      expect(
        Exploration.validerEntrees({ codesCentreInteret: ['27', '14'] })
      ).to.deep.equal(
        failure(
          new MauvaiseCommandeError("Il faut au moins 3 centres d'intérêt")
        )
      )
    })

    it("refuse un centre d'intérêt choisi deux fois", () => {
      expect(
        Exploration.validerEntrees({ codesCentreInteret: ['27', '14', '27'] })
      ).to.deep.equal(
        failure(
          new MauvaiseCommandeError("Un centre d'intérêt est choisi deux fois")
        )
      )
    })

    it("refuse un centre d'intérêt absent des pastilles", () => {
      expect(
        Exploration.validerEntrees({ codesCentreInteret: ['27', '14', '99'] })
      ).to.deep.equal(
        failure(new MauvaiseCommandeError("Centre d'intérêt inconnu : 99"))
      )
    })
  })

  describe('decider', () => {
    function uneExploration(
      proposition: Partial<Exploration.Proposition> = {}
    ): Exploration {
      return {
        id: 'exploration-1',
        idJeune: 'jeune-1',
        profil: unProfilInvite(),
        versionAlgo: 'v0',
        nbCandidates: 1,
        entrees: { codesCentreInteret: ['27', '14', '17'] },
        dateCreation: maintenant.minus({ minutes: 5 }),
        propositions: [
          {
            id: 'proposition-1',
            ordre: 1,
            codeRome: 'D1102',
            dateMajFiche: maintenant.minus({ days: 1 }),
            raisons: ['27'],
            ...proposition
          }
        ]
      }
    }

    it('enregistre la décision et sa date', () => {
      // When
      const result = Exploration.decider(
        uneExploration(),
        'proposition-1',
        Exploration.Decision.AIME,
        maintenant
      )

      // Then
      expect(result).to.deep.equal(
        success({
          ...uneExploration().propositions[0],
          decision: Exploration.Decision.AIME,
          dateDecision: maintenant
        })
      )
    })

    it("garde la date d'origine quand la même décision est rejouée", () => {
      // Given
      const dateOrigine = maintenant.minus({ minutes: 1 })
      const exploration = uneExploration({
        decision: Exploration.Decision.PASSE,
        dateDecision: dateOrigine
      })

      // When
      const result = Exploration.decider(
        exploration,
        'proposition-1',
        Exploration.Decision.PASSE,
        maintenant
      )

      // Then
      expect(result).to.deep.equal(success(exploration.propositions[0]))
    })

    it('remplace une décision différente', () => {
      // Given
      const exploration = uneExploration({
        decision: Exploration.Decision.PASSE,
        dateDecision: maintenant.minus({ minutes: 1 })
      })

      // When
      const result = Exploration.decider(
        exploration,
        'proposition-1',
        Exploration.Decision.AIME,
        maintenant
      )

      // Then
      expect(result).to.deep.equal(
        success({
          ...exploration.propositions[0],
          decision: Exploration.Decision.AIME,
          dateDecision: maintenant
        })
      )
    })

    it("refuse une proposition qui n'est pas dans l'exploration", () => {
      expect(
        Exploration.decider(
          uneExploration(),
          'autre-proposition',
          Exploration.Decision.AIME,
          maintenant
        )
      ).to.deep.equal(
        failure(new NonTrouveError('Proposition', 'autre-proposition'))
      )
    })
  })

  describe('estTerminee', () => {
    it("n'est pas terminée tant qu'une proposition n'a pas de décision", () => {
      // Given
      const exploration = uneExplorationDe([
        Exploration.Decision.AIME,
        undefined
      ])

      // When
      const terminee = Exploration.estTerminee(exploration)

      // Then
      expect(terminee).to.be.false()
    })

    it('est terminée quand toutes les propositions ont une décision', () => {
      // Given
      const exploration = uneExplorationDe([
        Exploration.Decision.AIME,
        Exploration.Decision.PASSE
      ])

      // When
      const terminee = Exploration.estTerminee(exploration)

      // Then
      expect(terminee).to.be.true()
    })

    it('est terminée quand elle ne propose rien', () => {
      // When
      const terminee = Exploration.estTerminee(uneExplorationDe([]))

      // Then
      expect(terminee).to.be.true()
    })
  })

  describe('cloturer', () => {
    it('pose le résultat et la date de favori sur les seules propositions retenues', () => {
      // Given
      const exploration = uneExplorationDe([
        Exploration.Decision.AIME,
        Exploration.Decision.PASSE,
        Exploration.Decision.AIME
      ])
      const retenues = [
        exploration.propositions[0],
        exploration.propositions[2]
      ]

      // When
      const cloturee = Exploration.cloturer(exploration, retenues, maintenant)

      // Then
      expect(cloturee).to.deep.equal({
        ...exploration,
        resultat: {
          idsPropositions: ['proposition-1', 'proposition-3'],
          date: maintenant
        },
        propositions: [
          { ...exploration.propositions[0], dateFavori: maintenant },
          exploration.propositions[1],
          { ...exploration.propositions[2], dateFavori: maintenant }
        ]
      })
    })

    it("pose un résultat vide quand rien n'est retenu", () => {
      // Given
      const exploration = uneExplorationDe([Exploration.Decision.PASSE])

      // When
      const cloturee = Exploration.cloturer(exploration, [], maintenant)

      // Then
      expect(cloturee).to.deep.equal({
        ...exploration,
        resultat: { idsPropositions: [], date: maintenant }
      })
    })

    it('renvoie telle quelle une exploration déjà clôturée', () => {
      // Given
      const exploration: Exploration = {
        ...uneExplorationDe([Exploration.Decision.AIME]),
        resultat: {
          idsPropositions: ['proposition-1'],
          date: maintenant.minus({ minutes: 1 })
        }
      }

      // When
      const cloturee = Exploration.cloturer(exploration, [], maintenant)

      // Then
      expect(cloturee).to.equal(exploration)
    })
  })

  describe('Factory', () => {
    let idService: StubbedClass<IdService>
    let dateService: StubbedClass<DateService>
    let algo: {
      version: string
      proposer: sinon.SinonStub
      retenir: sinon.SinonStub
    }
    let factory: Exploration.Factory

    beforeEach(() => {
      idService = stubClass(IdService)
      idService.uuid
        .onCall(0)
        .returns('exploration-1')
        .onCall(1)
        .returns('proposition-1')
        .onCall(2)
        .returns('proposition-2')
      dateService = stubClass(DateService)
      dateService.now.returns(maintenant)
      algo = { version: 'v0', proposer: sinon.stub(), retenir: sinon.stub() }
      factory = new Exploration.Factory(
        idService,
        dateService,
        algo as AlgoOrientation
      )
    })

    it("crée l'exploration avec ce qui explique le tirage, et numérote les propositions dans l'ordre de l'algo", () => {
      // Given
      const dateMajD1102 = maintenant.minus({ days: 1 })
      const dateMajG1602 = maintenant.minus({ days: 2 })
      const fiches = [
        {
          codeRome: 'D1102',
          dateMaj: dateMajD1102,
          codesCentreInteret: ['27']
        },
        {
          codeRome: 'G1602',
          dateMaj: dateMajG1602,
          codesCentreInteret: ['14']
        },
        { codeRome: 'A1101', dateMaj: maintenant, codesCentreInteret: ['17'] }
      ]
      algo.proposer.returns([
        { fiche: fiches[1], raisons: ['14'] },
        { fiche: fiches[0], raisons: ['27'] }
      ])
      const entrees = { codesCentreInteret: ['27', '14', '17'] }

      // When
      const exploration = factory.creer(
        'jeune-1',
        unProfilInvite(),
        entrees,
        fiches
      )

      // Then
      expect(algo.proposer).to.have.been.calledOnceWithExactly(
        { codesCentreInteret: ['27', '14', '17'] },
        fiches
      )
      expect(exploration).to.deep.equal({
        id: 'exploration-1',
        idJeune: 'jeune-1',
        profil: unProfilInvite(),
        versionAlgo: 'v0',
        nbCandidates: 3,
        entrees,
        dateCreation: maintenant,
        propositions: [
          {
            id: 'proposition-1',
            ordre: 1,
            codeRome: 'G1602',
            dateMajFiche: dateMajG1602,
            raisons: ['14']
          },
          {
            id: 'proposition-2',
            ordre: 2,
            codeRome: 'D1102',
            dateMajFiche: dateMajD1102,
            raisons: ['27']
          }
        ]
      })
    })
  })
})
