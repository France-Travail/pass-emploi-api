import { Controller, Get, Param, Query } from '@nestjs/common'
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { GetDetailOffreEngagementQueryHandler } from '../../application/queries/get-detail-offre-engagement.query.handler'
import { GetOffresEngagementQueryHandler } from '../../application/queries/get-offres-engagement.query.handler'
import {
  DetailOffreEngagementQueryModel,
  OffresEngagementQueryModel
} from '../../application/queries/query-models/service-civique.query-model'
import { Authentification } from '../../domain/authentification'
import { Offre } from '../../domain/offre/offre'
import { Utilisateur } from '../decorators/authenticated.decorator'
import { CustomSwaggerApiOAuth2 } from '../decorators/swagger.decorator'
import { UserJourney } from '../monitoring/user-journey.decorator'
import { handleResult } from './result.handler'
import { GetOffresEngagementQueryParams } from './validation/services-civique.inputs'

@Controller('offres-engagement')
@UserJourney('recherche_offres')
@CustomSwaggerApiOAuth2()
@ApiTags("Offres d'engagement")
export class OffresEngagementController {
  constructor(
    private readonly getOffresEngagementQueryHandler: GetOffresEngagementQueryHandler,
    private readonly getDetailOffreEngagementQueryHandler: GetDetailOffreEngagementQueryHandler
  ) {}

  @ApiOperation({
    summary:
      "Recherche des missions d'engagement : service civique, bénévolat, sapeurs-pompiers volontaires, réserve opérationnelle"
  })
  @Get()
  @ApiResponse({ type: OffresEngagementQueryModel })
  async getOffresEngagement(
    @Query() queryParams: GetOffresEngagementQueryParams,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<OffresEngagementQueryModel> {
    const result = await this.getOffresEngagementQueryHandler.execute(
      {
        ...queryParams,
        typeMission:
          queryParams.typeMission ??
          Offre.Engagement.TypeMission.SERVICE_CIVIQUE
      },
      utilisateur
    )

    return handleResult(result)
  }

  @Get(':idOffre')
  @ApiResponse({ type: DetailOffreEngagementQueryModel })
  async getDetailOffreEngagement(
    @Param('idOffre') idOffre: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<DetailOffreEngagementQueryModel> {
    const result = await this.getDetailOffreEngagementQueryHandler.execute(
      { idOffre },
      utilisateur
    )

    return handleResult(result)
  }
}
