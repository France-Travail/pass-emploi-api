import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post
} from '@nestjs/common'
import { DateTime } from 'luxon'
import { CreerActionCommandHandler } from '../../application/commands/creer-action.command.handler'
import { ModifierActionCommandHandler } from '../../application/commands/modifier-action.command.handler'
import { SupprimerActionCommandHandler } from '../../application/commands/supprimer-action.command.handler'
import { GetActionQueryHandler } from '../../application/queries/get-action.query.handler'
import { GetActionsJeuneQueryHandler } from '../../application/queries/get-actions-jeune.query.handler'
import { ActionQueryModel } from '../../application/queries/query-models/action.query-model'
import { Utilisateur } from '../../domain/utilisateur'
import { UtilisateurConnecte } from '../auth/authentification.guard'
import { handleResult } from './result.handler'
import {
  CreerActionPayload,
  ModifierActionPayload
} from './validation/actions.inputs'

// Mêmes routes pour le jeune et le conseiller : c'est l'authorizer qui fait la différence.
@Controller()
export class ActionsController {
  constructor(
    private readonly creerActionCommandHandler: CreerActionCommandHandler,
    private readonly modifierActionCommandHandler: ModifierActionCommandHandler,
    private readonly supprimerActionCommandHandler: SupprimerActionCommandHandler,
    private readonly getActionQueryHandler: GetActionQueryHandler,
    private readonly getActionsJeuneQueryHandler: GetActionsJeuneQueryHandler
  ) {}

  @Get('jeunes/:idJeune/actions')
  async getActionsDuJeune(
    @Param('idJeune') idJeune: string,
    @UtilisateurConnecte() utilisateur: Utilisateur
  ): Promise<ActionQueryModel[]> {
    return handleResult(
      await this.getActionsJeuneQueryHandler.execute({ idJeune }, utilisateur)
    )
  }

  @Post('jeunes/:idJeune/actions')
  async creerAction(
    @Param('idJeune') idJeune: string,
    @Body() payload: CreerActionPayload,
    @UtilisateurConnecte() utilisateur: Utilisateur
  ): Promise<{ id: string }> {
    return handleResult(
      await this.creerActionCommandHandler.execute(
        {
          idJeune,
          contenu: payload.contenu,
          description: payload.description,
          dateEcheance: versDateTime(payload.dateEcheance)
        },
        utilisateur
      )
    )
  }

  @Get('actions/:idAction')
  async getAction(
    @Param('idAction') idAction: string,
    @UtilisateurConnecte() utilisateur: Utilisateur
  ): Promise<ActionQueryModel> {
    return handleResult(
      await this.getActionQueryHandler.execute({ idAction }, utilisateur)
    )
  }

  @Patch('actions/:idAction')
  @HttpCode(204)
  async modifierAction(
    @Param('idAction') idAction: string,
    @Body() payload: ModifierActionPayload,
    @UtilisateurConnecte() utilisateur: Utilisateur
  ): Promise<void> {
    handleResult(
      await this.modifierActionCommandHandler.execute(
        {
          idAction,
          contenu: payload.contenu,
          description: payload.description,
          statut: payload.statut,
          dateEcheance: payload.dateEcheance
            ? versDateTime(payload.dateEcheance)
            : undefined
        },
        utilisateur
      )
    )
  }

  @Delete('actions/:idAction')
  @HttpCode(204)
  async supprimerAction(
    @Param('idAction') idAction: string,
    @UtilisateurConnecte() utilisateur: Utilisateur
  ): Promise<void> {
    handleResult(
      await this.supprimerActionCommandHandler.execute(
        { idAction },
        utilisateur
      )
    )
  }
}

// Une date sans fuseau ("2026-12-05") est lue à l'heure de Paris, pas du serveur.
function versDateTime(iso: string): DateTime {
  return DateTime.fromISO(iso, { zone: 'Europe/Paris' })
}
