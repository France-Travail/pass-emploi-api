import { UserJourney } from '../monitoring/user-journey.decorator'
import { Controller, Get, Param, Query } from '@nestjs/common'
import { ApiResponse, ApiTags } from '@nestjs/swagger'
import { handleResult } from 'src/infrastructure/routes/result.handler'
import { GetDetailOffreEngagementQueryHandler } from '../../application/queries/get-detail-offre-engagement.query.handler'
import { GetOffresEngagementQueryHandler } from '../../application/queries/get-offres-engagement.query.handler'
import {
  DetailServiceCiviqueQueryModel,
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

    const {
      id: _id,
      typeMission: _typeMission,
      ...detail
    } = handleResult(result)
    return detail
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
      results: results.map(({ typeMission: _typeMission, ...offre }) => offre)
    }
  }
}
