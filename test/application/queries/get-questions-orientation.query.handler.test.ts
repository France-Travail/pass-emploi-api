import { GetQuestionsOrientationQueryHandler } from '../../../src/application/queries/get-questions-orientation.query.handler'
import { expect } from '../../utils'

describe('GetQuestionsOrientationQueryHandler', () => {
  it("renvoie les 3 questions et leurs pastilles dans l'ordre des écrans", async () => {
    // When
    const questions = await new GetQuestionsOrientationQueryHandler().handle({})

    // Then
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
