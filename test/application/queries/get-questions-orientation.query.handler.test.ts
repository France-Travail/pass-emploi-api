import { GetQuestionsOrientationQueryHandler } from '../../../src/application/queries/get-questions-orientation.query.handler'
import { Exploration } from '../../../src/domain/orientation/exploration'
import { expect } from '../../utils'

describe('GetQuestionsOrientationQueryHandler', () => {
  it("renvoie les 3 questions et leurs pastilles dans l'ordre des écrans", async () => {
    // When
    const { nbMinimumChoix, questions } =
      await new GetQuestionsOrientationQueryHandler().handle({})

    // Then
    expect(nbMinimumChoix).to.equal(Exploration.NB_MIN_CENTRES_INTERET)
    expect(questions.map(question => question.code)).to.deep.equal([
      'AIMES_FAIRE',
      'COMPTE_POUR_TOI',
      'T_ATTIRE'
    ])
    expect(questions[0].titre).to.equal("Qu'est-ce que tu aimes faire ?")
    expect(questions[0].pastilles[0]).to.deep.equal({
      codeCentreInteret: '27',
      libelle: 'Cuisiner'
    })
  })
})
