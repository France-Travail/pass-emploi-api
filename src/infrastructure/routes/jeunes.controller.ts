import { UserJourney } from '../monitoring/user-journey.decorator'
import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query
} from '@nestjs/common'
import { ApiHeader, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger'
import { DateTime } from 'luxon'
import { DateService } from '../../utils/date-service'
import {
  ArchiverJeuneCommand,
  ArchiverJeuneCommandHandler
} from 'src/application/commands/archiver-jeune.command.handler'
import { DeleteJeuneInactifCommandHandler } from 'src/application/commands/delete-jeune-inactif.command.handler'
import { DeleteJeuneCommandHandler } from 'src/application/commands/delete-jeune.command.handler'
import { SupprimerCompteInviteCommandHandler } from 'src/application/commands/supprimer-compte-invite.command.handler'
import {
  GenererPlanActionCommand,
  GenererPlanActionCommandHandler
} from 'src/application/commands/generer-plan-action.command.handler'
import { RecupererPlanActionQueryHandler } from 'src/application/queries/recuperer-plan-action.query.handler'
import { PlanActionQueryModel } from 'src/application/queries/query-models/plan-action.query-model'
import { RecupererQuestionnaireQueryHandler } from 'src/application/queries/recuperer-questionnaire.query.handler'
import { QuestionnaireQueryModel } from 'src/application/queries/query-models/questionnaire.query-model'
import {
  ChangerStatutTachePlanActionPayload,
  toPlanInvite,
  toReponsesQuestionnaire,
  GenererPlanActionPayload
} from 'src/infrastructure/routes/validation/plan-action.inputs'
import { ChangerStatutTachePlanActionCommandHandler } from 'src/application/commands/changer-statut-tache-plan-action.command.handler'
import { ReprendreCompteInviteCommandHandler } from 'src/application/commands/reprendre-compte-invite.command.handler'
import { CreerExplorationOrientationCommandHandler } from 'src/application/commands/orientation/creer-exploration-orientation.command.handler'
import { DeciderPropositionOrientationCommandHandler } from 'src/application/commands/orientation/decider-proposition-orientation.command.handler'
import { RetirerMetierFavoriOrientationCommandHandler } from 'src/application/commands/orientation/retirer-metier-favori-orientation.command.handler'
import { GetMetiersFavorisOrientationQueryHandler } from 'src/application/queries/get-metiers-favoris-orientation.query.handler'
import {
  DecisionPropositionOrientationQueryModel,
  ExplorationOrientationQueryModel,
  MetiersFavorisOrientationQueryModel
} from 'src/application/queries/query-models/orientation.query-model'
import { SupprimerTachePlanActionCommandHandler } from 'src/application/commands/supprimer-tache-plan-action.command.handler'
import {
  TransfererJeunesConseillerCommand,
  TransfererJeunesConseillerCommandHandler
} from 'src/application/commands/transferer-jeunes-conseiller.command.handler'
import { UpdateJeuneConfigurationApplicationCommandHandler } from 'src/application/commands/update-jeune-configuration-application.command.handler'
import { UpdateJeunePreferencesCommandHandler } from 'src/application/commands/update-preferences-jeune.command.handler'
import { GetCommunicationsJeuneQueryHandler } from 'src/application/queries/get-communications-jeune.query.handler'
import {
  GetCGUJeuneQuery,
  GetCGUJeuneQueryHandler
} from 'src/application/queries/get-cgu-jeune.query.handler'
import { GetConseillersJeuneQueryHandler } from 'src/application/queries/get-conseillers-jeune.query.handler.db'
import { GetDetailJeuneQueryHandler } from 'src/application/queries/get-detail-jeune.query.handler.db'
import {
  GetFonctionnalitesJeuneQuery,
  GetFonctionnalitesJeuneQueryHandler
} from 'src/application/queries/get-fonctionnalites-jeune.query.handler'
import { GetJeuneHomeActionsQueryHandler } from 'src/application/queries/get-jeune-home-actions.query.handler.db'
import { GetJeuneHomeAgendaQueryHandler } from 'src/application/queries/get-jeune-home-agenda.query.handler.db'
import {
  GetPreferencesJeuneQuery,
  GetPreferencesJeuneQueryHandler
} from 'src/application/queries/get-preferences-jeune.query.handler.db'
import { JeuneHomeAgendaQueryModel } from 'src/application/queries/query-models/home-jeune-suivi.query-model'
import { JeuneHomeActionQueryModel } from 'src/application/queries/query-models/home-jeune.query-model'
import {
  DetailJeuneQueryModel,
  HistoriqueConseillerJeuneQueryModel,
  CGUJeuneQueryModel,
  PreferencesJeuneQueryModel
} from 'src/application/queries/query-models/jeunes.query-model'
import { FonctionnalitesJeuneQueryModel } from 'src/application/queries/query-models/fonctionnalites.query-model'
import { CommunicationsJeuneQueryModel } from 'src/application/queries/query-models/communications.query-model'
import { ResultatsRechercheMessageQueryModel } from 'src/application/queries/query-models/resultats-recherche-message-query.model'
import { RechercherMessageQueryHandler } from 'src/application/queries/rechercher-message.query.handler'
import { Result } from 'src/building-blocks/types/result'
import { Authentification } from 'src/domain/authentification'
import { estInvite } from 'src/domain/profil'
import { RechercherMessagePayload } from 'src/infrastructure/routes/validation/messages.input'
import { UpdateJeuneCommandHandler } from '../../application/commands/update-jeune.command.handler'
import {
  ComptageJeuneQueryModel,
  GetComptageJeuneQueryHandler
} from '../../application/queries/get-comptage-jeune.query.handler.db'
import {
  GetNotificationsJeuneQueryHandler,
  NotificationJeuneQueryModel
} from '../../application/queries/get-notifications-jeune.query.handler.db'
import { AccessToken, Utilisateur } from '../decorators/authenticated.decorator'
import { RouteCouteuse } from '../decorators/route-couteuse.decorator'
import { CustomSwaggerApiOAuth2 } from '../decorators/swagger.decorator'
import { handleResult } from './result.handler'
import {
  ArchiverJeunePayload,
  MaintenantQueryParams,
  ReprendreCompteInvitePayload,
  TransfererConseillerPayload,
  UpdateConfigurationInput,
  UpdateJeunePayload,
  UpdateJeunePreferencesPayload
} from './validation/jeunes.inputs'
import {
  CreerExplorationOrientationPayload,
  DeciderPropositionOrientationPayload
} from './validation/orientation.inputs'

@Controller('jeunes')
@UserJourney('compte_jeune')
@CustomSwaggerApiOAuth2()
@ApiTags('Jeunes')
export class JeunesController {
  constructor(
    private readonly getDetailJeuneQueryHandler: GetDetailJeuneQueryHandler,
    private readonly updateJeuneConfigurationApplicationCommandHandler: UpdateJeuneConfigurationApplicationCommandHandler,
    private readonly updateJeuneCommandHandler: UpdateJeuneCommandHandler,
    private readonly getJeuneHomeActionsQueryHandler: GetJeuneHomeActionsQueryHandler,
    private readonly getJeuneHomeSuiviQueryHandler: GetJeuneHomeAgendaQueryHandler,
    private readonly transfererJeunesConseillerCommandHandler: TransfererJeunesConseillerCommandHandler,
    private readonly deleteJeuneCommandHandler: DeleteJeuneCommandHandler,
    private readonly supprimerCompteInviteCommandHandler: SupprimerCompteInviteCommandHandler,
    private readonly archiverJeuneCommandHandler: ArchiverJeuneCommandHandler,
    private readonly deleteJeuneInactifCommandHandler: DeleteJeuneInactifCommandHandler,
    private readonly getConseillersJeuneQueryHandler: GetConseillersJeuneQueryHandler,
    private readonly updateJeunePreferencesCommandHandler: UpdateJeunePreferencesCommandHandler,
    private readonly getPreferencesJeuneQueryHandler: GetPreferencesJeuneQueryHandler,
    private readonly getFonctionnalitesJeuneQueryHandler: GetFonctionnalitesJeuneQueryHandler,
    private readonly getCommunicationsJeuneQueryHandler: GetCommunicationsJeuneQueryHandler,
    private readonly getCGUJeuneQueryHandler: GetCGUJeuneQueryHandler,
    private rechercherMessageCommandHandler: RechercherMessageQueryHandler,
    private getNotificationsJeuneQueryHandler: GetNotificationsJeuneQueryHandler,
    private getComptageJeuneQueryHandler: GetComptageJeuneQueryHandler,
    private genererPlanActionCommandHandler: GenererPlanActionCommandHandler,
    private recupererPlanActionQueryHandler: RecupererPlanActionQueryHandler,
    private recupererQuestionnaireQueryHandler: RecupererQuestionnaireQueryHandler,
    private changerStatutTachePlanActionCommandHandler: ChangerStatutTachePlanActionCommandHandler,
    private supprimerTachePlanActionCommandHandler: SupprimerTachePlanActionCommandHandler,
    private reprendreCompteInviteCommandHandler: ReprendreCompteInviteCommandHandler,
    private creerExplorationOrientationCommandHandler: CreerExplorationOrientationCommandHandler,
    private deciderPropositionOrientationCommandHandler: DeciderPropositionOrientationCommandHandler,
    private getMetiersFavorisOrientationQueryHandler: GetMetiersFavorisOrientationQueryHandler,
    private retirerMetierFavoriOrientationCommandHandler: RetirerMetierFavoriOrientationCommandHandler
  ) {}

  @Get(':idJeune/comptage')
  @ApiOperation({
    summary:
      'Récupère le comptage des heures du jeune. La réponse est cachée pendant 1h.',
    description: 'Autorisé pour un jeune et son conseiller'
  })
  @ApiResponse({
    type: DetailJeuneQueryModel
  })
  async getComptageJeune(
    @Param('idJeune') idJeune: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur,
    @AccessToken() accessToken: string
  ): Promise<ComptageJeuneQueryModel> {
    const result = await this.getComptageJeuneQueryHandler.execute(
      {
        idJeune,
        accessToken
      },
      utilisateur
    )

    return handleResult(result)
  }

  @Get(':idJeune')
  @ApiResponse({
    type: DetailJeuneQueryModel
  })
  async getDetailJeune(
    @Param('idJeune') idJeune: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<DetailJeuneQueryModel | undefined> {
    const result = await this.getDetailJeuneQueryHandler.execute(
      {
        idJeune
      },
      utilisateur
    )

    return handleResult(result)
  }

  @Get(':idJeune/notifications')
  @UserJourney('notifications')
  @ApiResponse({
    type: NotificationJeuneQueryModel,
    isArray: true
  })
  async getNotificationsJeune(
    @Param('idJeune') idJeune: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<NotificationJeuneQueryModel[]> {
    const result = await this.getNotificationsJeuneQueryHandler.execute(
      {
        idJeune
      },
      utilisateur
    )

    return handleResult(result)
  }

  @Get(':idJeune/conseillers')
  @ApiResponse({
    type: HistoriqueConseillerJeuneQueryModel,
    isArray: true
  })
  async getConseillersJeune(
    @Param('idJeune') idJeune: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<HistoriqueConseillerJeuneQueryModel[]> {
    const result = await this.getConseillersJeuneQueryHandler.execute(
      {
        idJeune
      },
      utilisateur
    )

    return handleResult(result)
  }

  // Appelée au login ET en cycle foreground (>24h) pour rafraîchir dateDerniereActivite, pas seulement au démarrage à froid.
  @ApiHeader({
    name: 'x-appversion',
    required: false
  })
  @ApiHeader({
    name: 'x-installationid',
    required: false
  })
  @ApiHeader({
    name: 'x-instanceid',
    required: false
  })
  @Put(':idJeune/configuration-application')
  async updateConfiguration(
    @Param('idJeune') idJeune: string,
    @Body() updateConfigurationInput: UpdateConfigurationInput,
    @Utilisateur() utilisateur: Authentification.Utilisateur,
    @Headers('x-appversion') appVersion?: string,
    @Headers('x-installationid') installationId?: string,
    @Headers('x-instanceid') instanceId?: string
  ): Promise<void> {
    const result =
      await this.updateJeuneConfigurationApplicationCommandHandler.execute(
        {
          idJeune,
          pushNotificationToken:
            updateConfigurationInput.registration_token || undefined,
          appVersion,
          installationId,
          instanceId,
          fuseauHoraire: updateConfigurationInput.fuseauHoraire
        },
        utilisateur
      )

    return handleResult(result)
  }

  @Get(':idJeune/home/actions')
  @UserJourney('suivi_actions')
  @ApiOperation({ deprecated: true })
  @ApiResponse({
    type: JeuneHomeActionQueryModel
  })
  async getHomeActions(
    @Param('idJeune') idJeune: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<JeuneHomeActionQueryModel> {
    return this.getJeuneHomeActionsQueryHandler.execute(
      { idJeune },
      utilisateur
    )
  }

  @Get(':idJeune/home/agenda')
  @UserJourney('agenda')
  @ApiResponse({
    type: JeuneHomeAgendaQueryModel
  })
  async getHomeAgenda(
    @Param('idJeune') idJeune: string,
    @Query() queryParams: MaintenantQueryParams,
    @Utilisateur() utilisateur: Authentification.Utilisateur,
    @AccessToken() accessToken: string
  ): Promise<JeuneHomeAgendaQueryModel> {
    const result = await this.getJeuneHomeSuiviQueryHandler.execute(
      {
        idJeune,
        maintenant: queryParams.maintenant,
        accessToken: accessToken
      },
      utilisateur
    )

    return handleResult(result)
  }

  @Post('transferer')
  @UserJourney('portefeuille_conseiller')
  @HttpCode(200)
  async transfererConseiller(
    @Body() transfererConseillerPayload: TransfererConseillerPayload,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<void> {
    const command: TransfererJeunesConseillerCommand = {
      idConseillerSource: transfererConseillerPayload.idConseillerSource,
      idConseillerCible: transfererConseillerPayload.idConseillerCible,
      idsJeunes: transfererConseillerPayload.idsJeune,
      estTemporaire: Boolean(transfererConseillerPayload.estTemporaire),
      provenanceUtilisateur: Authentification.Type.CONSEILLER
    }
    const result = await this.transfererJeunesConseillerCommandHandler.execute(
      command,
      utilisateur
    )

    return handleResult(result)
  }

  @Delete(':idJeune')
  @HttpCode(HttpStatus.NO_CONTENT)
  async supprimerJeune(
    @Param('idJeune') idJeune: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<void> {
    let result: Result

    switch (utilisateur.type) {
      case Authentification.Type.CONSEILLER:
        result = await this.deleteJeuneInactifCommandHandler.execute(
          {
            idConseiller: utilisateur.id,
            idJeune
          },
          utilisateur
        )
        break
      case Authentification.Type.JEUNE:
        result = estInvite(utilisateur.profil.structure)
          ? await this.supprimerCompteInviteCommandHandler.execute(
              { idJeune },
              utilisateur
            )
          : await this.deleteJeuneCommandHandler.execute(
              {
                idJeune
              },
              utilisateur
            )
        break
      default:
        throw new ForbiddenException(
          "Vous n'avez pas le droit d'effectuer cette action"
        )
    }

    return handleResult(result)
  }

  @Post(':idJeune/archiver')
  @HttpCode(HttpStatus.NO_CONTENT)
  async archiverJeune(
    @Param('idJeune') idJeune: string,
    @Body() archiverJeunePayload: ArchiverJeunePayload,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<void> {
    const command: ArchiverJeuneCommand = {
      idJeune,
      motif: archiverJeunePayload.motif,
      commentaire: archiverJeunePayload.commentaire
    }
    if (archiverJeunePayload.dateFinAccompagnement) {
      command.dateFinAccompagnement = DateTime.fromISO(
        archiverJeunePayload.dateFinAccompagnement,
        { setZone: true }
      )
    }

    const result = await this.archiverJeuneCommandHandler.execute(
      command,
      utilisateur
    )

    return handleResult(result)
  }

  @ApiOperation({
    summary: 'Modifie les préférences de partage des informations du jeune'
  })
  @Put(':idJeune/preferences')
  async udpateJeunePreferences(
    @Param('idJeune') idJeune: string,
    @Body() updateJeunePreferencesPayload: UpdateJeunePreferencesPayload,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<void> {
    const command = {
      idJeune,
      partageFavoris: updateJeunePreferencesPayload.partageFavoris,
      alertesOffres: updateJeunePreferencesPayload.alertesOffres,
      messages: updateJeunePreferencesPayload.messages,
      creationActionConseiller:
        updateJeunePreferencesPayload.creationActionConseiller,
      rendezVousSessions: updateJeunePreferencesPayload.rendezVousSessions,
      rappelActions: updateJeunePreferencesPayload.rappelActions,
      actualitesMilo: updateJeunePreferencesPayload.actuMilo
    }
    const result = await this.updateJeunePreferencesCommandHandler.execute(
      command,
      utilisateur
    )

    return handleResult(result)
  }

  @ApiOperation({
    summary: 'Modifie les infos du jeune'
  })
  @Patch(':idJeune')
  async udpateJeune(
    @Param('idJeune') idJeune: string,
    @Body() updateJeunePayload: UpdateJeunePayload,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<void> {
    const command = {
      idJeune,
      dateSignatureCGU: updateJeunePayload.dateSignatureCGU
    }
    const result = await this.updateJeuneCommandHandler.execute(
      command,
      utilisateur
    )

    return handleResult(result)
  }

  @ApiOperation({
    summary: 'Récupère la date de signature des CGU du jeune',
    description:
      'Autorisé pour un jeune, accompagné ou non. dateSignatureCGU est absente si le jeune ne les a pas encore signées.'
  })
  @ApiResponse({ type: CGUJeuneQueryModel })
  @Get(':idJeune/cgu')
  async getCGUJeune(
    @Param('idJeune') idJeune: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<CGUJeuneQueryModel> {
    const query: GetCGUJeuneQuery = { idJeune }
    const result = await this.getCGUJeuneQueryHandler.execute(
      query,
      utilisateur
    )

    return handleResult(result)
  }

  @ApiOperation({
    summary: 'Récupère les préférences de partage des informations du jeune'
  })
  @Get(':idJeune/preferences')
  async getPreferencesJeune(
    @Param('idJeune') idJeune: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<PreferencesJeuneQueryModel> {
    const query: GetPreferencesJeuneQuery = {
      idJeune
    }
    const result = await this.getPreferencesJeuneQueryHandler.execute(
      query,
      utilisateur
    )

    return handleResult(result)
  }

  @ApiOperation({
    summary: 'Récupère les fonctionnalités actives du jeune',
    description:
      "Autorisé pour un jeune. Ne renvoie que les fonctionnalités dont la date d'activation est atteinte, ou qui n'en ont pas."
  })
  @ApiResponse({ type: FonctionnalitesJeuneQueryModel })
  @Get(':idJeune/fonctionnalites')
  async getFonctionnalitesJeune(
    @Param('idJeune') idJeune: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<FonctionnalitesJeuneQueryModel> {
    const query: GetFonctionnalitesJeuneQuery = { idJeune }
    const result = await this.getFonctionnalitesJeuneQueryHandler.execute(
      query,
      utilisateur
    )

    return handleResult(result)
  }

  @ApiOperation({
    summary: 'Récupère les communications visibles du jeune',
    description:
      "Autorisé pour un jeune. Renvoie la communication JEUNE × IN_APP visible maintenant dont la date de fin est la plus proche, s'il y en a une."
  })
  @ApiResponse({ type: CommunicationsJeuneQueryModel })
  @Get(':idJeune/communications')
  async getCommunicationsJeune(
    @Param('idJeune') idJeune: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<CommunicationsJeuneQueryModel> {
    const result = await this.getCommunicationsJeuneQueryHandler.execute(
      { idJeune },
      utilisateur
    )

    return handleResult(result)
  }

  @Get(':idJeune/messages')
  @UserJourney('messagerie')
  @ApiOperation({
    summary: 'Recherche un mot-clé dans une conversation',
    description: 'Autorisé pour un conseiller'
  })
  @ApiResponse({
    type: ResultatsRechercheMessageQueryModel
  })
  async rechercherMessage(
    @Param('idJeune') idJeune: string,
    @Query() query: RechercherMessagePayload,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<ResultatsRechercheMessageQueryModel> {
    const result = await this.rechercherMessageCommandHandler.execute(
      {
        recherche: query.recherche,
        idBeneficiaire: idJeune
      },
      utilisateur
    )

    return handleResult(result)
  }

  @Post(':idJeune/plan-action')
  @RouteCouteuse()
  @UserJourney('plan_action')
  @ApiOperation({
    summary: "Génère une suggestion de plan d'action",
    description: 'Autorisé pour un bénéficiaire, invité compris'
  })
  @ApiResponse({ type: PlanActionQueryModel })
  async genererPlanAction(
    @Param('idJeune') idJeune: string,
    @Body() payload: GenererPlanActionPayload,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<PlanActionQueryModel> {
    const command: GenererPlanActionCommand = {
      idJeune,
      situation: payload.situation,
      precisionSituation: payload.precisionAutre,
      besoins: payload.goals,
      contraintes: payload.obstacles ?? [],
      // setZone conserve le décalage écrit dans la chaîne, pour que la date
      // civile ne glisse pas d'un jour au passage dans le fuseau du serveur
      dateNaissance: payload.dateNaissance
        ? DateTime.fromISO(payload.dateNaissance, { setZone: true })
        : undefined,
      domaineProfessionnelVise: payload.domaine,
      domaineProfessionnelInconnu: payload.domaineInconnu,
      communeResidence: payload.habitation ?? undefined,
      communeRecherche: payload.villeRecherche ?? undefined,
      rayonKm: payload.rayonKm ?? undefined
    }
    const result = await this.genererPlanActionCommandHandler.execute(
      command,
      utilisateur
    )

    return handleResult(result)
  }

  @Get(':idJeune/plan-action')
  @UserJourney('plan_action')
  @ApiOperation({
    summary: "Récupère le dernier plan d'action généré pour un bénéficiaire",
    description: 'Autorisé pour un bénéficiaire connecté'
  })
  @ApiResponse({ type: PlanActionQueryModel })
  async recupererPlanAction(
    @Param('idJeune') idJeune: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<PlanActionQueryModel> {
    const result = await this.recupererPlanActionQueryHandler.execute(
      { idJeune },
      utilisateur
    )

    return handleResult(result)
  }

  @Get(':idJeune/questionnaire')
  @UserJourney('questionnaire')
  @ApiOperation({
    summary: "Récupère le questionnaire ayant servi à générer le plan d'action",
    description: 'Autorisé pour un bénéficiaire connecté'
  })
  @ApiResponse({ type: QuestionnaireQueryModel })
  async recupererQuestionnaire(
    @Param('idJeune') idJeune: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<QuestionnaireQueryModel> {
    const result = await this.recupererQuestionnaireQueryHandler.execute(
      { idJeune },
      utilisateur
    )

    return handleResult(result)
  }

  @Post(':idInvite/reprise-invite')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UserJourney('reprise_invite')
  @ApiOperation({
    summary: 'Rattache au compte connecté les données du compte invité',
    description:
      "Appelé par l'invité. Preuve : access token du compte connecté. Rejouable : 204 si l'invité est déjà repris. Le plan invité optionnel est enregistré, avec le questionnaire qui l'a généré, si le jeune connecté n'en a pas déjà un."
  })
  async reprendreCompteInvite(
    @Param('idInvite') idInvite: string,
    @Body() payload: ReprendreCompteInvitePayload,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<void> {
    const result = await this.reprendreCompteInviteCommandHandler.execute(
      {
        idInvite,
        jetonConnecte: payload.jetonConnecte,
        ...(payload.plan ? { plan: toPlanInvite(payload.plan) } : {}),
        ...(payload.questionnaire
          ? { questionnaire: toReponsesQuestionnaire(payload.questionnaire) }
          : {})
      },
      utilisateur
    )

    return handleResult(result)
  }

  @Patch(':idJeune/plan-action/taches/:idTache')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UserJourney('update_plan_action_tache')
  @ApiOperation({
    summary:
      "Coche ou décoche une tâche du plan d'action, en déclarant une action ou une démarche selon le profil",
    description: 'Autorisé pour un bénéficiaire connecté'
  })
  async changerStatutTachePlanAction(
    @Param('idJeune') idJeune: string,
    @Param('idTache', new ParseUUIDPipe()) idTache: string,
    @Body() payload: ChangerStatutTachePlanActionPayload,
    @Utilisateur() utilisateur: Authentification.Utilisateur,
    @AccessToken() accessToken: string
  ): Promise<void> {
    const result =
      await this.changerStatutTachePlanActionCommandHandler.execute(
        {
          idJeune,
          idTache,
          terminee: payload.terminee,
          date: DateService.fromStringToLocaleDateTime(payload.date),
          commentaire: payload.commentaire,
          accessToken
        },
        utilisateur
      )

    return handleResult(result)
  }

  @Delete(':idJeune/plan-action/taches/:idTache')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UserJourney('delete_plan_action_tache')
  @ApiOperation({
    summary: "Supprime une tâche du plan d'action",
    description: 'Autorisé pour un bénéficiaire connecté'
  })
  async supprimerTachePlanAction(
    @Param('idJeune') idJeune: string,
    @Param('idTache', new ParseUUIDPipe()) idTache: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<void> {
    const result = await this.supprimerTachePlanActionCommandHandler.execute(
      { idJeune, idTache },
      utilisateur
    )

    return handleResult(result)
  }

  @Post(':idJeune/orientation/explorations')
  @UserJourney('orientation_explorations')
  @ApiOperation({
    summary:
      "Propose des métiers à explorer selon les centres d'intérêt choisis",
    description: 'Autorisé pour un bénéficiaire, invité compris'
  })
  @ApiResponse({ type: ExplorationOrientationQueryModel })
  async creerExplorationOrientation(
    @Param('idJeune') idJeune: string,
    @Body() payload: CreerExplorationOrientationPayload,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<ExplorationOrientationQueryModel> {
    const result = await this.creerExplorationOrientationCommandHandler.execute(
      { idJeune, codesCentreInteret: payload.codesCentreInteret },
      utilisateur
    )

    return handleResult(result)
  }

  @Put(
    ':idJeune/orientation/explorations/:idExploration/propositions/:idProposition'
  )
  @UserJourney('orientation_decision')
  @ApiOperation({
    summary: 'Enregistre la décision du jeune sur un métier proposé',
    description:
      "Autorisé pour un bénéficiaire, invité compris. Renvoie les métiers retenus quand la décision termine l'exploration"
  })
  @ApiResponse({ type: DecisionPropositionOrientationQueryModel })
  async deciderPropositionOrientation(
    @Param('idJeune') idJeune: string,
    @Param('idExploration', new ParseUUIDPipe()) idExploration: string,
    @Param('idProposition', new ParseUUIDPipe()) idProposition: string,
    @Body() payload: DeciderPropositionOrientationPayload,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<DecisionPropositionOrientationQueryModel> {
    const result =
      await this.deciderPropositionOrientationCommandHandler.execute(
        { idJeune, idExploration, idProposition, decision: payload.decision },
        utilisateur
      )

    return handleResult(result)
  }

  @Get(':idJeune/orientation/favoris')
  @UserJourney('orientation_favoris_recuperer')
  @ApiOperation({
    summary: 'Récupère les métiers favoris du jeune',
    description:
      "Autorisé pour un bénéficiaire, invité compris. Ce sont les métiers retenus à la fin de la dernière exploration terminée, moins ceux retirés, dans l'ordre des cartes"
  })
  @ApiResponse({ type: MetiersFavorisOrientationQueryModel })
  async getMetiersFavorisOrientation(
    @Param('idJeune') idJeune: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<MetiersFavorisOrientationQueryModel> {
    return this.getMetiersFavorisOrientationQueryHandler.execute(
      { idJeune },
      utilisateur
    )
  }

  @Delete(':idJeune/orientation/favoris/:codeRome')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UserJourney('orientation_favoris_retirer')
  @ApiOperation({
    summary: 'Retire un métier des favoris du jeune',
    description:
      "Autorisé pour un bénéficiaire, invité compris. Sans effet si le métier n'est pas dans ses favoris"
  })
  async retirerMetierFavoriOrientation(
    @Param('idJeune') idJeune: string,
    @Param('codeRome') codeRome: string,
    @Utilisateur() utilisateur: Authentification.Utilisateur
  ): Promise<void> {
    const result =
      await this.retirerMetierFavoriOrientationCommandHandler.execute(
        { idJeune, codeRome },
        utilisateur
      )

    return handleResult(result)
  }
}
