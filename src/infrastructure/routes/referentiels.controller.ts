import { UserJourney } from '../monitoring/user-journey.decorator'
import { Controller, Get, Query } from '@nestjs/common'
import { ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger'
import { SkipThrottle } from '@nestjs/throttler'
import { GetCatalogueDemarchesQueryHandler } from 'src/application/queries/get-catalogue-demarches.query.handler'
import { ThematiqueQueryModel } from 'src/application/queries/query-models/catalogue.query-model'
import { GetActionsPredefiniesQueryHandler } from '../../application/queries/action/get-actions-predefinies.query.handler'
import { GetTypesQualificationsQueryHandler } from '../../application/queries/action/get-types-qualifications.query.handler'
import { GetAgencesQueryHandler } from '../../application/queries/get-agences.query.handler.db'
import {
  GetCommunesEtDepartementsQuery,
  GetCommunesEtDepartementsQueryHandler
} from '../../application/queries/get-communes-et-departements.query.handler.db'
import {
  GetMetiersRomeQuery,
  GetMetiersRomeQueryHandler
} from '../../application/queries/get-metiers-rome.query.handler.db'
import { GetQuestionsOrientationQueryHandler } from '../../application/queries/get-questions-orientation.query.handler'
import { GetMotifsSuppressionJeuneQueryHandler } from '../../application/queries/get-motifs-suppression-jeune.query.handler'
import { GetStructuresAccompagnementQueryHandler } from '../../application/queries/get-structures-accompagnement.query.handler'
import {
  ActionPredefinieQueryModel,
  TypeQualificationQueryModel
} from '../../application/queries/query-models/actions.query-model'
import { AgenceQueryModel } from '../../application/queries/query-models/agence.query-model'
import { CommunesEtDepartementsQueryModel } from '../../application/queries/query-models/communes-et-departements.query-model'
import { MotifSuppressionJeuneQueryModel } from '../../application/queries/query-models/jeunes.query-model'
import { QuestionOrientationQueryModel } from '../../application/queries/query-models/orientation.query-model'
import { MetiersRomeQueryModel } from '../../application/queries/query-models/metiers-rome.query-model'
import { TypeRendezVousQueryModel } from '../../application/queries/query-models/rendez-vous.query-model'
import { StructureAccompagnementQueryModel } from '../../application/queries/query-models/structures-accompagnement.query-model'
import { GetTypesRendezVousQueryHandler } from '../../application/queries/rendez-vous/get-types-rendez-vous.query.handler'
import { Authentification } from '../../domain/authentification'
import { AccessToken, Utilisateur } from '../decorators/authenticated.decorator'
import { Public } from '../decorators/public.decorator'
import { CustomSwaggerApiOAuth2 } from '../decorators/swagger.decorator'
import { handleResult } from './result.handler'
import { GetAgencesQueryParams } from './validation/agences.inputs'
import { GetStructuresAccompagnementQueryParams } from './validation/structures-accompagnement.inputs'

@Controller('referentiels')
@UserJourney('referentiels')
@ApiTags('Referentiels')
export class ReferentielsController {
  constructor(
    private readonly getCommunesEtDepartementsQueryHandler: GetCommunesEtDepartementsQueryHandler,
    private readonly getMetiersRomeQueryHandler: GetMetiersRomeQueryHandler,
    private readonly getTypesRendezvousQueryHandler: GetTypesRendezVousQueryHandler,
    private readonly getCatalogueDemarchesQueryHandler: GetCatalogueDemarchesQueryHandler,
    private readonly getAgencesQueryHandler: GetAgencesQueryHandler,
    private readonly getMotifsSuppressionJeuneQueryHandler: GetMotifsSuppressionJeuneQueryHandler,
    private readonly getTypesQualificationsQueryHandler: GetTypesQualificationsQueryHandler,
    private readonly getActionsPredefiniesQueryHandler: GetActionsPredefiniesQueryHandler,
    private readonly getStructuresAccompagnementQueryHandler: GetStructuresAccompagnementQueryHandler,
    private readonly getQuestionsOrientationQueryHandler: GetQuestionsOrientationQueryHandler
  ) {}

  @Get('communes-et-departements')
  @Public()
  @ApiResponse({
    type: CommunesEtDepartementsQueryModel,
    isArray: true
  })
  @ApiQuery({ name: 'villesOnly', required: false, type: 'boolean' })
  async getCommunesEtDepartements(
    @Query('recherche') recherche: string,
    @Query('villesOnly') villesOnly: string
  ): Promise<CommunesEtDepartementsQueryModel[]> {
    const query: GetCommunesEtDepartementsQuery = { recherche }
    query.villesOnly = villesOnly === 'true'
    return this.getCommunesEtDepartementsQueryHandler.execute(query)
  }

  @Get('metiers')
  @Public()
  @ApiResponse({
    type: MetiersRomeQueryModel,
    isArray: true
  })
  async getMetiers(
    @Query('recherche') recherche: string
  ): Promise<MetiersRomeQueryModel[]> {
    const query: GetMetiersRomeQuery = { recherche }
    return this.getMetiersRomeQueryHandler.execute(query)
  }

  @Get('types-rendezvous')
  @Public()
  // Appelée côté serveur par pass-emploi-web : tous les conseillers partagent son
  // IP de sortie. Liste constante en mémoire, un flood ne coûte presque rien.
  @SkipThrottle({ ip: true })
  @ApiResponse({
    type: TypeRendezVousQueryModel,
    isArray: true
  })
  async getTypesRendezvous(): Promise<TypeRendezVousQueryModel[]> {
    return this.getTypesRendezvousQueryHandler.execute({})
  }

  @Get('orientation/questions')
  @Public()
  @ApiResponse({
    type: QuestionOrientationQueryModel,
    isArray: true
  })
  async getQuestionsOrientation(): Promise<QuestionOrientationQueryModel[]> {
    return this.getQuestionsOrientationQueryHandler.execute({})
  }

  @Get('pole-emploi/catalogue-demarches')
  @CustomSwaggerApiOAuth2()
  async getCatalogueDemarches(
    @AccessToken() accessToken: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<ThematiqueQueryModel[]> {
    return this.getCatalogueDemarchesQueryHandler.execute(
      { accessToken, structure: utilisateur.profil.structure },
      utilisateur
    )
  }

  @Get('agences')
  @CustomSwaggerApiOAuth2()
  @ApiResponse({
    type: AgenceQueryModel,
    isArray: true
  })
  async getAgences(
    @Query() queryParams: GetAgencesQueryParams,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<AgenceQueryModel[]> {
    return this.getAgencesQueryHandler.execute(queryParams, utilisateur)
  }

  @Get('motifs-suppression-jeune')
  @CustomSwaggerApiOAuth2()
  @ApiResponse({
    type: MotifSuppressionJeuneQueryModel,
    isArray: true
  })
  async getMotifsSuppressionJeune(
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<MotifSuppressionJeuneQueryModel[]> {
    const result = await this.getMotifsSuppressionJeuneQueryHandler.execute({
      profil: utilisateur.profil
    })

    return handleResult(result)
  }

  @Get('qualifications-actions/types')
  @CustomSwaggerApiOAuth2()
  @ApiResponse({
    type: TypeQualificationQueryModel,
    isArray: true
  })
  async getTypesQualificationsActions(): Promise<
    TypeQualificationQueryModel[]
  > {
    return this.getTypesQualificationsQueryHandler.execute({})
  }

  @Get('actions-predefinies')
  @CustomSwaggerApiOAuth2()
  @ApiResponse({
    type: ActionPredefinieQueryModel,
    isArray: true
  })
  async getActionsPredefinies(): Promise<ActionPredefinieQueryModel[]> {
    return this.getActionsPredefiniesQueryHandler.execute({})
  }

  @Get('structures-accompagnement')
  @UserJourney('structures_accompagnement')
  @CustomSwaggerApiOAuth2()
  @ApiOperation({
    summary:
      "Récupère la Mission Locale ou les agences France Travail de la commune de l'invité",
    description: 'Réservé au mode invité'
  })
  @ApiResponse({ type: StructureAccompagnementQueryModel, isArray: true })
  async getStructuresAccompagnement(
    @Query() params: GetStructuresAccompagnementQueryParams,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<StructureAccompagnementQueryModel[]> {
    const result = await this.getStructuresAccompagnementQueryHandler.execute(
      {
        type: params.type,
        codeInsee: params.codeInsee,
        codePostal: params.codePostal
      },
      utilisateur
    )

    return handleResult(result)
  }
}
