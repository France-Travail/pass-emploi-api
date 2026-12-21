import { Injectable } from '@nestjs/common'
import { DateService } from 'src/utils/date-service'

import { QueryHandler } from '../../building-blocks/types/query-handler'
import { Query } from '../../building-blocks/types/query'
import { Result } from '../../building-blocks/types/result'
import { Authentification } from '../../domain/authentification'
import { TOUT_PROFIL_SAUF_INVITE } from '../../domain/profil'
import { FavoriOffreEngagementSqlModel } from '../../infrastructure/sequelize/models/favori-offre-engagement.sql-model'
import { Offre } from '../../domain/offre/offre'
import { JeuneAuthorizer } from '../authorizers/jeune-authorizer'
import { FavoriOffreServiceCiviqueQueryModel } from './query-models/service-civique.query-model'

export interface GetFavorisOffresEngagementJeuneQuery extends Query {
  idJeune: string
}

@Injectable()
export class GetFavorisServiceCiviqueJeuneQueryHandler extends QueryHandler<
  GetFavorisOffresEngagementJeuneQuery,
  FavoriOffreServiceCiviqueQueryModel[]
> {
  readonly profilsAutorises = TOUT_PROFIL_SAUF_INVITE

  constructor(private jeuneAuthorizer: JeuneAuthorizer) {
    super('GetFavorisServiceCiviqueJeuneQueryHandler')
  }

  async handle(
    query: GetFavorisOffresEngagementJeuneQuery
  ): Promise<FavoriOffreServiceCiviqueQueryModel[]> {
    const favorisSql = await FavoriOffreEngagementSqlModel.findAll({
      attributes: ['idOffre', 'typeMission', 'dateCreation', 'dateCandidature'],
      where: {
        idJeune: query.idJeune
      },
      order: [['date_creation', 'DESC']]
    })

    return fromSqlToQueryModel(favorisSql)
  }

  async authorize(
    query: GetFavorisOffresEngagementJeuneQuery,
    utilisateur: Authentification.Utilisateur
  ): Promise<Result> {
    return this.jeuneAuthorizer.autoriserLeJeune(query.idJeune, utilisateur)
  }

  async monitor(): Promise<void> {
    return
  }
}

export function fromSqlToQueryModel(
  favoriOffreEngagementSqlModels: FavoriOffreEngagementSqlModel[]
): FavoriOffreServiceCiviqueQueryModel[] {
  return favoriOffreEngagementSqlModels.map(favori => {
    return {
      id: favori.idOffre,
      ...(favori.typeMission && {
        typeMission: favori.typeMission as Offre.Engagement.TypeMission
      }),
      dateCreation: DateService.fromJSDateToISOString(favori.dateCreation),
      dateCandidature: favori.dateCandidature
        ? DateService.fromJSDateToISOString(favori.dateCandidature)
        : undefined
    }
  })
}
