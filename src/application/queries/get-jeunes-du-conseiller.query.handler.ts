import { Inject, Injectable } from '@nestjs/common'
import { DroitsInsuffisantsError } from '../../building-blocks/domain-error'
import { QueryHandler } from '../../building-blocks/handler'
import {
  emptySuccess,
  failure,
  Result,
  success
} from '../../building-blocks/result'
import { Jeune, JeuneRepositoryToken } from '../../domain/jeune'
import { Utilisateur } from '../../domain/utilisateur'

export interface GetJeunesDuConseillerQuery {
  idConseiller: string
}

export interface JeuneQueryModel {
  id: string
  prenom: string
  nom: string
}

// Portefeuille du conseiller : point d'entrée pour retrouver les actions de ses jeunes.
@Injectable()
export class GetJeunesDuConseillerQueryHandler extends QueryHandler<
  GetJeunesDuConseillerQuery,
  JeuneQueryModel[]
> {
  constructor(
    @Inject(JeuneRepositoryToken)
    private readonly jeuneRepository: Jeune.Repository
  ) {
    super('GetJeunesDuConseillerQueryHandler')
  }

  protected async authorize(
    query: GetJeunesDuConseillerQuery,
    utilisateur: Utilisateur
  ): Promise<Result> {
    return utilisateur.type === Utilisateur.Type.CONSEILLER &&
      utilisateur.id === query.idConseiller
      ? emptySuccess()
      : failure(new DroitsInsuffisantsError())
  }

  protected async handle(
    query: GetJeunesDuConseillerQuery
  ): Promise<Result<JeuneQueryModel[]>> {
    const jeunes = await this.jeuneRepository.findAllByConseiller(
      query.idConseiller
    )
    return success(jeunes.map(({ id, prenom, nom }) => ({ id, prenom, nom })))
  }
}
