import { Offre } from '../../../domain/offre/offre'
import { FavoriOffreEngagementSqlModel } from '../../sequelize/models/favori-offre-engagement.sql-model'

export function sqlToOffreServiceCivique(
  favoriOffreEngagementSqlModel: FavoriOffreEngagementSqlModel
): Offre.Favori.ServiceCivique {
  return {
    id: favoriOffreEngagementSqlModel.idOffre,
    ...(favoriOffreEngagementSqlModel.typeMission && {
      typeMission:
        favoriOffreEngagementSqlModel.typeMission as Offre.Engagement.TypeMission
    }),
    domaine: favoriOffreEngagementSqlModel.domaine,
    ville: favoriOffreEngagementSqlModel.ville ?? undefined,
    titre: favoriOffreEngagementSqlModel.titre,
    organisation: favoriOffreEngagementSqlModel.organisation ?? undefined,
    dateDeDebut: favoriOffreEngagementSqlModel.dateDeDebut ?? undefined
  }
}
