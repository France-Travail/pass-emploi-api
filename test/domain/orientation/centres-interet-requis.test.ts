import { trouverCentresInteretManquants } from 'src/domain/orientation/centres-interet-requis'
import { expect } from 'test/utils'

describe('trouverCentresInteretManquants', () => {
  it('renvoie les codes requis absents des codes importés', () => {
    // When
    const manquants = trouverCentresInteretManquants(
      ['9', '13', '14'],
      new Set(['9', '14', '20'])
    )

    // Then
    expect(manquants).to.deep.equal(['13'])
  })

  it('ne renvoie rien quand tous les codes requis sont importés', () => {
    // When
    const manquants = trouverCentresInteretManquants(
      ['9', '13'],
      new Set(['9', '13', '14'])
    )

    // Then
    expect(manquants).to.deep.equal([])
  })

  it("ne renvoie rien quand aucun code n'est requis", () => {
    // When
    const manquants = trouverCentresInteretManquants([], new Set())

    // Then
    expect(manquants).to.deep.equal([])
  })
})
