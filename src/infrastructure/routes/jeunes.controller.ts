import { Body, Controller, HttpCode, Param, Put } from '@nestjs/common'
import { MettreAJourPushTokenCommandHandler } from '../../application/commands/mettre-a-jour-push-token.command.handler'
import { Utilisateur } from '../../domain/utilisateur'
import { UtilisateurConnecte } from '../auth/oidc.auth-guard'
import { handleResult } from './result.handler'
import { ConfigurationApplicationPayload } from './validation/jeunes.inputs'

@Controller('jeunes')
export class JeunesController {
  constructor(
    private readonly mettreAJourPushTokenCommandHandler: MettreAJourPushTokenCommandHandler
  ) {}

  @Put(':idJeune/configuration-application')
  @HttpCode(200)
  async mettreAJourConfiguration(
    @Param('idJeune') idJeune: string,
    @Body() payload: ConfigurationApplicationPayload,
    @UtilisateurConnecte() utilisateur: Utilisateur
  ): Promise<void> {
    handleResult(
      await this.mettreAJourPushTokenCommandHandler.execute(
        { idJeune, token: payload.registration_token },
        utilisateur
      )
    )
  }
}
