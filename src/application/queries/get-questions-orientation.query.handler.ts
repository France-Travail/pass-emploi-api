import { Injectable } from '@nestjs/common'
import { Query } from '../../building-blocks/types/query'
import { QueryHandler } from '../../building-blocks/types/query-handler'
import { emptySuccess, Result } from '../../building-blocks/types/result'
import { Exploration } from '../../domain/orientation/exploration'
import { QUESTIONS_ORIENTATION } from '../../domain/orientation/pastilles'
import { TOUT_PROFIL } from '../../domain/profil'
import { toQuestionOrientationQueryModel } from './query-mappers/orientation.query-mapper'
import { QuestionsOrientationQueryModel } from './query-models/orientation.query-model'

@Injectable()
export class GetQuestionsOrientationQueryHandler extends QueryHandler<
  Query,
  QuestionsOrientationQueryModel
> {
  readonly profilsAutorises = TOUT_PROFIL

  constructor() {
    super('GetQuestionsOrientationQueryHandler')
  }

  async handle(_query: Query): Promise<QuestionsOrientationQueryModel> {
    return {
      nbMinimumChoix: Exploration.NB_MIN_CENTRES_INTERET,
      questions: QUESTIONS_ORIENTATION.map(toQuestionOrientationQueryModel)
    }
  }

  async authorize(): Promise<Result> {
    return emptySuccess()
  }

  async monitor(): Promise<void> {
    return
  }
}
