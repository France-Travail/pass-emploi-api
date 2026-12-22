import { DateTime } from 'luxon'
import { AlgoOrientationV0 } from '../../../src/domain/orientation/algo-orientation'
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
      { codesCentreInteret: ['27', '14', '17'], graine: 42 },
      desFiches(50)
    )

    // Then
    expect(propositions).to.have.length(AlgoOrientationV0.NB_PROPOSITIONS)
    expect(new Set(propositions.map(p => p.fiche.codeRome)).size).to.equal(10)
  })

  it('propose tout le vivier quand il a moins de 10 fiches', () => {
    // When
    const propositions = algo.proposer(
      { codesCentreInteret: ['27', '14', '17'], graine: 42 },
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
      { codesCentreInteret: ['27', '14', '17'], graine: 42 },
      []
    )

    // Then
    expect(propositions).to.deep.equal([])
  })

  it("rejoue exactement le même tirage avec la même graine, quel que soit l'ordre du vivier", () => {
    // Given
    const fiches = desFiches(50)
    const demande = { codesCentreInteret: ['27', '14', '17'], graine: 1234 }

    // When
    const premier = algo.proposer(demande, fiches)
    const rejoue = algo.proposer(demande, [...fiches].reverse())

    // Then
    expect(rejoue).to.deep.equal(premier)
  })

  it('tire autre chose avec une autre graine', () => {
    // Given
    const fiches = desFiches(50)

    // When
    const premier = algo.proposer(
      { codesCentreInteret: ['27', '14', '17'], graine: 1 },
      fiches
    )
    const autre = algo.proposer(
      { codesCentreInteret: ['27', '14', '17'], graine: 2 },
      fiches
    )

    // Then
    expect(autre).not.to.deep.equal(premier)
  })

  it("donne pour raisons les centres d'intérêt choisis que la fiche partage", () => {
    // When
    const fiche = uneFiche('D1102', ['27', '14', '3'])
    const propositions = algo.proposer(
      { codesCentreInteret: ['27', '14', '17'], graine: 42 },
      [fiche]
    )

    // Then
    expect(propositions).to.deep.equal([{ fiche, raisons: ['27', '14'] }])
  })

  it("écarte une fiche qui ne partage aucun centre d'intérêt choisi", () => {
    // When
    const propositions = algo.proposer(
      { codesCentreInteret: ['27', '14', '17'], graine: 42 },
      [uneFiche('D1102', ['27']), uneFiche('G1602', ['3'])]
    )

    // Then
    expect(propositions.map(p => p.fiche.codeRome)).to.deep.equal(['D1102'])
  })
})
