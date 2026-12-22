import { UserJourney } from '../monitoring/user-journey.decorator'
import { Controller, Get, Param, Query } from '@nestjs/common'
import { ApiResponse, ApiTags } from '@nestjs/swagger'
import { handleResult } from 'src/infrastructure/routes/result.handler'
import { GetDetailOffreEngagementQueryHandler } from '../../application/queries/get-detail-offre-engagement.query.handler'
import { GetOffresEngagementQueryHandler } from '../../application/queries/get-offres-engagement.query.handler'
import {
  DetailOffreEngagementQueryModel,
  DetailServiceCiviqueQueryModel,
  OffreEngagementQueryModel,
  ServiceCiviqueQueryModel,
  ServicesCiviqueQueryModel
} from '../../application/queries/query-models/service-civique.query-model'
import { Authentification } from '../../domain/authentification'
import { Offre } from '../../domain/offre/offre'
import { Utilisateur } from '../decorators/authenticated.decorator'
import { CustomSwaggerApiOAuth2 } from '../decorators/swagger.decorator'
import { GetServicesCiviqueQueryParams } from './validation/services-civique.inputs'

@Controller()
@UserJourney('recherche_offres')
@CustomSwaggerApiOAuth2()
@ApiTags('Services Civique')
export class ServicesCiviqueController {
  constructor(
    private readonly getOffresEngagementQueryHandler: GetOffresEngagementQueryHandler,
    private readonly getDetailOffreEngagementQueryHandler: GetDetailOffreEngagementQueryHandler
  ) {}

  @Get('services-civique')
  @ApiResponse({
    type: ServiceCiviqueQueryModel,
    isArray: true
  })
  async getServicesCiviqueV1(
    @Query() findServicesCiviqueQuery: GetServicesCiviqueQueryParams,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<ServiceCiviqueQueryModel[]> {
    const { results } = await this.getServicesCivique(
      findServicesCiviqueQuery,
      utilisateur
    )
    return results
  }

  @Get('v2/services-civique')
  @ApiResponse({
    type: ServicesCiviqueQueryModel
  })
  async getServicesCiviqueV2(
    @Query() findServicesCiviqueQuery: GetServicesCiviqueQueryParams,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<ServicesCiviqueQueryModel> {
    return this.getServicesCivique(findServicesCiviqueQuery, utilisateur)
  }

  @Get('services-civique/:idOffreEngagement')
  @ApiResponse({
    type: DetailServiceCiviqueQueryModel
  })
  async getDetailServiceCivique(
    @Param('idOffreEngagement') idOffreEngagement: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<DetailServiceCiviqueQueryModel> {
    const result = await this.getDetailOffreEngagementQueryHandler.execute(
      { idOffre: idOffreEngagement },
      utilisateur
    )

    return versDetailServiceCivique(handleResult(result))
  }

  private async getServicesCivique(
    findServicesCiviqueQuery: GetServicesCiviqueQueryParams,
    utilisateur: Authentification.Utilisateur
  ): Promise<ServicesCiviqueQueryModel> {
    const result = await this.getOffresEngagementQueryHandler.execute(
      {
        ...findServicesCiviqueQuery,
        typeMission: Offre.Engagement.TypeMission.SERVICE_CIVIQUE
      },
      utilisateur
    )

    const { pagination, results } = handleResult(result)
    return {
      pagination,
      results: results.map(versServiceCivique)
    }
  }
}

// Les routes /services-civique gardent leur format : l'app publiée les lit
function versServiceCivique(
  offre: OffreEngagementQueryModel
): ServiceCiviqueQueryModel {
  return {
    id: offre.id,
    titre: offre.titre,
    dateDeDebut: offre.dateDeDebut,
    domaine: offre.domaine,
    ville: offre.ville,
    organisation: offre.organisation,
    localisation: offre.localisation
  }
}

function versDetailServiceCivique(
  detail: DetailOffreEngagementQueryModel
): DetailServiceCiviqueQueryModel {
  return {
    titre: detail.titre,
    dateDeDebut: detail.dateDeDebut,
    dateDeFin: detail.dateDeFin,
    domaine: detail.domaine,
    ville: detail.ville,
    organisation: detail.organisation,
    lienAnnonce: detail.lienAnnonce,
    urlOrganisation: detail.urlOrganisation,
    adresseMission: detail.adresseMission,
    adresseOrganisation: detail.adresseOrganisation,
    codeDepartement: detail.codeDepartement,
    description: detail.description,
    codePostal: detail.codePostal,
    descriptionOrganisation: detail.descriptionOrganisation
  }
}
