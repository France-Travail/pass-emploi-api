import { UserJourney } from '../monitoring/user-journey.decorator'
import {
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  SetMetadata,
  UseGuards
} from '@nestjs/common'
import {
  ApiOperation,
  ApiResponse,
  ApiSecurity,
  ApiTags
} from '@nestjs/swagger'
import { EnregistrerVerificationStatutFTCommandHandler } from '../../application/commands/enregistrer-verification-statut-ft.command.handler'
import { UpdateUtilisateurInviteCommandHandler } from '../../application/commands/update-utilisateur-invite.command.handler'
import {
  UpdateUtilisateurCommand,
  UpdateUtilisateurCommandHandler
} from '../../application/commands/update-utilisateur.command.handler'
import { GetChatSecretsQueryHandler } from '../../application/queries/get-chat-secrets.query.handler'
import { GetUtilisateurQueryHandler } from '../../application/queries/get-utilisateur.query.handler'
import {
  ChatSecretsQueryModel,
  UtilisateurAvecStatutFTQueryModel,
  UtilisateurQueryModel
} from '../../application/queries/query-models/authentification.query-model'
import { Authentification } from '../../domain/authentification'
import { ApiKeyAuthGuard } from '../auth/api-key.auth-guard'
import { Utilisateur } from '../decorators/authenticated.decorator'
import { SkipOidcAuth } from '../decorators/skip-oidc-auth.decorator'
import { CustomSwaggerApiOAuth2 } from '../decorators/swagger.decorator'
import { handleResult } from './result.handler'
import {
  GetUtilisateurQueryParams,
  PutUtilisateurPayload,
  PutVerificationStatutFTPayload
} from './validation/authentification.inputs'

@Controller('auth')
@UserJourney('authentification')
@ApiTags('Authentification')
export class AuthentificationController {
  constructor(
    private updateUtilisateurCommandHandler: UpdateUtilisateurCommandHandler,
    private updateUtilisateurInviteCommandHandler: UpdateUtilisateurInviteCommandHandler,
    private getUtilisateurQueryHandler: GetUtilisateurQueryHandler,
    private getChatSecretsQueryHandler: GetChatSecretsQueryHandler,
    private enregistrerVerificationStatutFTCommandHandler: EnregistrerVerificationStatutFTCommandHandler
  ) {}

  @SkipOidcAuth()
  @UseGuards(ApiKeyAuthGuard)
  @ApiSecurity('api_key')
  @SetMetadata(
    Authentification.METADATA_IDENTIFIER_API_KEY_PARTENAIRE,
    Authentification.Partenaire.KEYCLOAK
  )
  @ApiOperation({
    summary:
      "Mode invité : crée le jeune invité s'il n'existe pas, sinon renvoie l'existant (idempotent)"
  })
  @Put('users/invite/:idAuthentification')
  @ApiResponse({
    type: UtilisateurQueryModel
  })
  async putUtilisateurInvite(
    @Param('idAuthentification', new ParseUUIDPipe({ version: '4' }))
    idAuthentification: string
  ): Promise<UtilisateurQueryModel> {
    const result = await this.updateUtilisateurInviteCommandHandler.execute({
      idUtilisateurAuth: idAuthentification
    })

    return handleResult(result)
  }

  @SkipOidcAuth()
  @UseGuards(ApiKeyAuthGuard)
  @ApiSecurity('api_key')
  @SetMetadata(
    Authentification.METADATA_IDENTIFIER_API_KEY_PARTENAIRE,
    Authentification.Partenaire.KEYCLOAK
  )
  @ApiOperation({
    summary:
      "Récupère un utilisateur jeune/conseiller, crée le conseiller PE/Milo si il n'existe pas"
  })
  @Put('users/:idAuthentification')
  @ApiResponse({
    type: UtilisateurQueryModel
  })
  async putUtilisateur(
    @Param('idAuthentification') idAuthentification: string,
    @Body() updateUserPayload: PutUtilisateurPayload
  ): Promise<UtilisateurQueryModel> {
    const command: UpdateUtilisateurCommand = {
      ...updateUserPayload,
      idUtilisateurAuth: idAuthentification
    }
    const result = await this.updateUtilisateurCommandHandler.execute(command)

    return handleResult(result)
  }

  @SkipOidcAuth()
  @UseGuards(ApiKeyAuthGuard)
  @ApiSecurity('api_key')
  @SetMetadata(
    Authentification.METADATA_IDENTIFIER_API_KEY_PARTENAIRE,
    Authentification.Partenaire.KEYCLOAK
  )
  @ApiOperation({
    summary: 'Récupère un utilisateur jeune/conseiller'
  })
  @Get('users/:idAuthentification')
  @ApiResponse({
    type: UtilisateurAvecStatutFTQueryModel
  })
  async getUtilisateur(
    @Param('idAuthentification') idAuthentification: string,
    @Query() queryParams: GetUtilisateurQueryParams
  ): Promise<UtilisateurAvecStatutFTQueryModel> {
    const result = await this.getUtilisateurQueryHandler.execute({
      idAuthentification: idAuthentification,
      typeUtilisateur: queryParams.typeUtilisateur,
      profil: {
        structure: queryParams.structure,
        dispositif: queryParams.dispositif ?? null
      }
    })

    return handleResult(result)
  }

  @SkipOidcAuth()
  @UseGuards(ApiKeyAuthGuard)
  @ApiSecurity('api_key')
  @SetMetadata(
    Authentification.METADATA_IDENTIFIER_API_KEY_PARTENAIRE,
    Authentification.Partenaire.KEYCLOAK
  )
  @ApiOperation({
    summary:
      "Enregistre le statut France Travail d'un jeune non accompagné, vérifié par connect au refresh de token",
    description:
      "Corps : { dispositif: DEMANDEUR_D_EMPLOI | ESPACE_CANDIDAT } ou { echec: true }. Le dispositif n'est modifié que si le jeune est toujours non accompagné. Renvoie l'utilisateur avec son profil à jour, à recopier dans les tokens."
  })
  @Put('users/:idAuthentification/dispositif')
  @ApiResponse({
    type: UtilisateurAvecStatutFTQueryModel
  })
  async putVerificationStatutFT(
    @Param('idAuthentification') idAuthentification: string,
    @Body() payload: PutVerificationStatutFTPayload
  ): Promise<UtilisateurAvecStatutFTQueryModel> {
    const result =
      await this.enregistrerVerificationStatutFTCommandHandler.execute({
        idAuthentification,
        resultat:
          payload.echec === true
            ? { echec: true }
            : { dispositif: payload.dispositif! }
      })

    return handleResult(result)
  }

  @ApiOperation({
    summary: 'Récupère le token et la clé de chiffrement du chat du jeune'
  })
  @Post('firebase/token')
  @CustomSwaggerApiOAuth2()
  async postFirebaseToken(
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<ChatSecretsQueryModel> {
    const queryModel = await this.getChatSecretsQueryHandler.execute(
      { utilisateur },
      utilisateur
    )

    if (queryModel) {
      return queryModel
    }

    throw new HttpException(
      `Could not find chat secrets`,
      HttpStatus.INTERNAL_SERVER_ERROR
    )
  }
}
