import { Injectable } from '@nestjs/common'
import { Query } from '../../building-blocks/types/query'
import { QueryHandler } from '../../building-blocks/types/query-handler'
import { emptySuccess, Result } from '../../building-blocks/types/result'
import { QUESTIONS_ORIENTATION } from '../../domain/orientation/pastilles'
import { TOUT_PROFIL } from '../../domain/profil'
import { QuestionOrientationQueryModel } from './query-models/orientation.query-model'

@Injectable()
export class GetQuestionsOrientationQueryHandler extends QueryHandler<
  Query,
  QuestionOrientationQueryModel[]
> {
  readonly profilsAutorises = TOUT_PROFIL

  constructor() {
    super('GetQuestionsOrientationQueryHandler')
  }

  async handle(_query: Query): Promise<QuestionOrientationQueryModel[]> {
    return QUESTIONS_ORIENTATION.map(question => ({
      code: question.code,
      titre: question.titre,
      pastilles: question.pastilles.map(pastille => ({
        codeCentreInteret: pastille.codeCentreInteret,
        libelle: pastille.libelle
      }))
    }))
  }

  async authorize(): Promise<Result> {
    return emptySuccess()
  }

  async monitor(): Promise<void> {
    return
  }
}
