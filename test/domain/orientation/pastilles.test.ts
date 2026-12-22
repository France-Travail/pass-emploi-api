import {
  CODES_CENTRES_INTERET_DES_PASTILLES,
  libelleDeLaPastille,
  QUESTIONS_ORIENTATION
} from '../../../src/domain/orientation/pastilles'
import { expect } from '../../utils'

describe("Pastilles d'orientation", () => {
  it("couvre les 30 centres d'intérêt ROME, une pastille chacun", () => {
    const codesAttendus = Array.from({ length: 30 }, (_, i) => String(i + 1))

    expect([...CODES_CENTRES_INTERET_DES_PASTILLES].sort()).to.deep.equal(
      codesAttendus.sort()
    )
  })

  it('répartit les pastilles en 3 questions de 10', () => {
    expect(
      QUESTIONS_ORIENTATION.map(question => question.pastilles.length)
    ).to.deep.equal([10, 10, 10])
  })

  it("retrouve le libellé d'une pastille par son code", () => {
    expect(libelleDeLaPastille('27')).to.equal('Cuisiner')
    expect(libelleDeLaPastille('99')).to.be.undefined()
  })
})
