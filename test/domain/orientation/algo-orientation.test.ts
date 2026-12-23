import { DateTime } from 'luxon'
import { AlgoOrientationV0 } from '../../../src/domain/orientation/algo-orientation'
import { Exploration } from '../../../src/domain/orientation/exploration'
import { ReferentielRome } from '../../../src/domain/orientation/referentiel-rome'
import { expect } from '../../utils'

describe('AlgoOrientationV0', () => {
  const algo = new AlgoOrientationV0()

  function uneFiche(
    codeRome: string,
    codesCentreInteret: string[]
  ): ReferentielRome.FicheCandidate {
    return {
      codeRome,
      dateMaj: DateTime.fromISO('2026-12-21T18:30:00Z'),
      codesCentreInteret
    }
  }

  function desFiches(nombre: number): ReferentielRome.FicheCandidate[] {
    return Array.from({ length: nombre }, (_, i) =>
      uneFiche(`A${String(i).padStart(4, '0')}`, ['27'])
    )
  }

  it('se déclare en version v0', () => {
    expect(algo.version).to.equal('v0')
  })

  it('propose 10 fiches distinctes quand le vivier est plus grand', () => {
    // When
    const propositions = algo.proposer(
      { codesCentreInteret: ['27', '14', '17'] },
      desFiches(50)
    )

    // Then
    expect(propositions).to.have.length(AlgoOrientationV0.NB_PROPOSITIONS)
    expect(new Set(propositions.map(p => p.fiche.codeRome)).size).to.equal(10)
  })

  it('propose tout le vivier quand il a moins de 10 fiches', () => {
    // When
    const propositions = algo.proposer(
      { codesCentreInteret: ['27', '14', '17'] },
      desFiches(4)
    )

    // Then
    expect(propositions.map(p => p.fiche.codeRome).sort()).to.deep.equal([
      'A0000',
      'A0001',
      'A0002',
      'A0003'
    ])
  })

  it('ne propose rien quand le vivier est vide', () => {
    // When
    const propositions = algo.proposer(
      { codesCentreInteret: ['27', '14', '17'] },
      []
    )

    // Then
    expect(propositions).to.deep.equal([])
  })

  it("donne pour raisons les centres d'intérêt choisis que la fiche partage", () => {
    // When
    const fiche = uneFiche('D1102', ['27', '14', '3'])
    const propositions = algo.proposer(
      { codesCentreInteret: ['27', '14', '17'] },
      [fiche]
    )

    // Then
    expect(propositions).to.deep.equal([{ fiche, raisons: ['27', '14'] }])
  })

  it("écarte une fiche qui ne partage aucun centre d'intérêt choisi", () => {
    // When
    const propositions = algo.proposer(
      { codesCentreInteret: ['27', '14', '17'] },
      [uneFiche('D1102', ['27']), uneFiche('G1602', ['3'])]
    )

    // Then
    expect(propositions.map(p => p.fiche.codeRome)).to.deep.equal(['D1102'])
  })

  describe('retenir', () => {
    function uneProposition(
      ordre: number,
      decision?: Exploration.Decision
    ): Exploration.Proposition {
      return {
        id: `proposition-${ordre}`,
        ordre,
        codeRome: `A${String(ordre).padStart(4, '0')}`,
        dateMajFiche: DateTime.fromISO('2026-12-21T18:30:00Z'),
        raisons: ['27'],
        decision
      }
    }

    it("retient les 3 premiers métiers aimés, dans l'ordre des cartes", () => {
      // Given
      const propositions = [5, 1, 4, 2, 3, 6, 7, 8, 9, 10].map(ordre =>
        uneProposition(
          ordre,
          ordre % 2 === 0
            ? Exploration.Decision.AIME
            : Exploration.Decision.PASSE
        )
      )

      // When
      const retenues = algo.retenir(propositions)

      // Then
      expect(AlgoOrientationV0.NB_METIERS_RETENUS).to.equal(3)
      expect(retenues.map(p => p.ordre)).to.deep.equal([2, 4, 6])
    })

    it('retient tous les métiers aimés quand il y en a moins de 3', () => {
      // When
      const retenues = algo.retenir([
        uneProposition(1, Exploration.Decision.PASSE),
        uneProposition(2, Exploration.Decision.AIME),
        uneProposition(3, Exploration.Decision.AIME)
      ])

      // Then
      expect(retenues.map(p => p.ordre)).to.deep.equal([2, 3])
    })

    it("ne retient rien quand aucun métier n'est aimé", () => {
      // When
      const retenues = algo.retenir([
        uneProposition(1, Exploration.Decision.PASSE),
        uneProposition(2)
      ])

      // Then
      expect(retenues).to.deep.equal([])
    })
  })
})
