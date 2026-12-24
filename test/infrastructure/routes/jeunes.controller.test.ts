import { HttpStatus, INestApplication } from '@nestjs/common'
import { randomUUID } from 'crypto'
import { DateTime } from 'luxon'
import { ArchiverJeuneCommandHandler } from 'src/application/commands/archiver-jeune.command.handler'
import { DeleteJeuneInactifCommandHandler } from 'src/application/commands/delete-jeune-inactif.command.handler'
import { DeleteJeuneCommandHandler } from 'src/application/commands/delete-jeune.command.handler'
import { SupprimerCompteInviteCommandHandler } from 'src/application/commands/supprimer-compte-invite.command.handler'
import { TransfererJeunesConseillerCommandHandler } from 'src/application/commands/transferer-jeunes-conseiller.command.handler'
import { UpdateJeuneConfigurationApplicationCommandHandler } from 'src/application/commands/update-jeune-configuration-application.command.handler'
import { UpdateJeunePreferencesCommandHandler } from 'src/application/commands/update-preferences-jeune.command.handler'
import { GetConseillersJeuneQueryHandler } from 'src/application/queries/get-conseillers-jeune.query.handler.db'
import { GetDetailJeuneQueryHandler } from 'src/application/queries/get-detail-jeune.query.handler.db'
import { GetFonctionnalitesJeuneQueryHandler } from 'src/application/queries/get-fonctionnalites-jeune.query.handler'
import { GetCGUJeuneQueryHandler } from 'src/application/queries/get-cgu-jeune.query.handler'
import { GetCommunicationsJeuneQueryHandler } from 'src/application/queries/get-communications-jeune.query.handler'
import { GetJeuneHomeActionsQueryHandler } from 'src/application/queries/get-jeune-home-actions.query.handler.db'
import { GetJeuneHomeAgendaQueryHandler } from 'src/application/queries/get-jeune-home-agenda.query.handler.db'
import { GetPreferencesJeuneQueryHandler } from 'src/application/queries/get-preferences-jeune.query.handler.db'
import { JeuneHomeAgendaQueryModel } from 'src/application/queries/query-models/home-jeune-suivi.query-model'
import {
  CGUJeuneQueryModel,
  PreferencesJeuneQueryModel
} from 'src/application/queries/query-models/jeunes.query-model'
import { FonctionnalitesJeuneQueryModel } from 'src/application/queries/query-models/fonctionnalites.query-model'
import { CommunicationsJeuneQueryModel } from 'src/application/queries/query-models/communications.query-model'
import { ResultatsRechercheMessageQueryModel } from 'src/application/queries/query-models/resultats-recherche-message-query.model'
import {
  RechercherMessageQuery,
  RechercherMessageQueryHandler
} from 'src/application/queries/rechercher-message.query.handler'
import {
  DomainError,
  DroitsInsuffisants,
  JeuneNonLieAuConseillerError,
  JeunePasInactifError,
  MauvaiseCommandeError,
  NonTrouveError
} from 'src/building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  success
} from 'src/building-blocks/types/result'
import { ArchiveJeune } from 'src/domain/archive-jeune'
import { Authentification } from 'src/domain/authentification'
import { JwtService } from 'src/infrastructure/auth/jwt.service'
import {
  TransfererConseillerPayload,
  UpdateConfigurationInput,
  UpdateJeunePreferencesPayload
} from 'src/infrastructure/routes/validation/jeunes.inputs'
import { RechercherMessagePayload } from 'src/infrastructure/routes/validation/messages.input'
import { DateService } from 'src/utils/date-service'
import * as request from 'supertest'
import {
  unHeaderAuthorization,
  unJwtPayloadValide,
  unJwtPayloadValideInvite,
  unJwtPayloadValideJeunePE,
  unUtilisateurDecode
} from 'test/fixtures/authentification.fixture'
import { uneDatetime } from 'test/fixtures/date.fixture'
import { uneActionQueryModel } from 'test/fixtures/query-models/action.query-model.fixtures'
import { StubbedClass, enleverLesUndefined, expect } from 'test/utils'
import { ensureUserAuthenticationFailsIfInvalid } from 'test/utils/ensure-user-authentication-fails-if-invalid'
import { getApplicationWithStubbedDependencies } from 'test/utils/module-for-testing'
import { GetComptageJeuneQueryHandler } from '../../../src/application/queries/get-comptage-jeune.query.handler.db'
import { unDetailJeuneQueryModel } from '../../fixtures/query-models/jeunes.query-model.fixtures'
import { ChangerStatutTachePlanActionCommandHandler } from '../../../src/application/commands/changer-statut-tache-plan-action.command.handler'
import { ReprendreCompteInviteCommandHandler } from '../../../src/application/commands/reprendre-compte-invite.command.handler'
import { SupprimerTachePlanActionCommandHandler } from '../../../src/application/commands/supprimer-tache-plan-action.command.handler'
import { RecupererQuestionnaireQueryHandler } from '../../../src/application/queries/recuperer-questionnaire.query.handler'
import { GenererPlanActionCommandHandler } from '../../../src/application/commands/generer-plan-action.command.handler'
import { Questionnaire } from '../../../src/domain/plan-action/questionnaire'
import { CreerExplorationOrientationCommandHandler } from '../../../src/application/commands/orientation/creer-exploration-orientation.command.handler'
import { DeciderPropositionOrientationCommandHandler } from '../../../src/application/commands/orientation/decider-proposition-orientation.command.handler'
import { ExplorationOrientationQueryModel } from '../../../src/application/queries/query-models/orientation.query-model'
import { RetirerMetierFavoriOrientationCommandHandler } from '../../../src/application/commands/orientation/retirer-metier-favori-orientation.command.handler'
import { GetMetiersFavorisOrientationQueryHandler } from '../../../src/application/queries/get-metiers-favoris-orientation.query.handler'
import { Exploration } from '../../../src/domain/orientation/exploration'
import { CODES_CENTRES_INTERET_DES_PASTILLES } from '../../../src/domain/orientation/pastilles'

describe('JeunesController', () => {
  let getDetailJeuneQueryHandler: StubbedClass<GetDetailJeuneQueryHandler>
  let getConseillersJeuneQueryHandler: StubbedClass<GetConseillersJeuneQueryHandler>
  let transfererJeunesConseillerCommandHandler: StubbedClass<TransfererJeunesConseillerCommandHandler>
  let deleteJeuneInactifCommandHandler: StubbedClass<DeleteJeuneInactifCommandHandler>
  let deleteJeuneCommandHandler: StubbedClass<DeleteJeuneCommandHandler>
  let supprimerCompteInviteCommandHandler: StubbedClass<SupprimerCompteInviteCommandHandler>
  let getJeuneHomeSuiviQueryHandler: StubbedClass<GetJeuneHomeAgendaQueryHandler>
  let getJeuneHomeActionsQueryHandler: StubbedClass<GetJeuneHomeActionsQueryHandler>
  let updateJeuneConfigurationApplicationCommandHandler: StubbedClass<UpdateJeuneConfigurationApplicationCommandHandler>
  let archiverJeuneCommandHandler: StubbedClass<ArchiverJeuneCommandHandler>
  let updateJeunePreferencesCommandHandler: StubbedClass<UpdateJeunePreferencesCommandHandler>
  let getPreferencesJeuneQueryHandler: StubbedClass<GetPreferencesJeuneQueryHandler>
  let getFonctionnalitesJeuneQueryHandler: StubbedClass<GetFonctionnalitesJeuneQueryHandler>
  let getCommunicationsJeuneQueryHandler: StubbedClass<GetCommunicationsJeuneQueryHandler>
  let getCGUJeuneQueryHandler: StubbedClass<GetCGUJeuneQueryHandler>
  let rechercherMessageQueryHandler: StubbedClass<RechercherMessageQueryHandler>
  let getComptageJeuneQueryHandler: StubbedClass<GetComptageJeuneQueryHandler>
  let changerStatutTachePlanActionCommandHandler: StubbedClass<ChangerStatutTachePlanActionCommandHandler>
  let reprendreCompteInviteCommandHandler: StubbedClass<ReprendreCompteInviteCommandHandler>
  let supprimerTachePlanActionCommandHandler: StubbedClass<SupprimerTachePlanActionCommandHandler>
  let recupererQuestionnaireQueryHandler: StubbedClass<RecupererQuestionnaireQueryHandler>
  let genererPlanActionCommandHandler: StubbedClass<GenererPlanActionCommandHandler>
  let creerExplorationOrientationCommandHandler: StubbedClass<CreerExplorationOrientationCommandHandler>
  let deciderPropositionOrientationCommandHandler: StubbedClass<DeciderPropositionOrientationCommandHandler>
  let getMetiersFavorisOrientationQueryHandler: StubbedClass<GetMetiersFavorisOrientationQueryHandler>
  let retirerMetierFavoriOrientationCommandHandler: StubbedClass<RetirerMetierFavoriOrientationCommandHandler>

  let jwtService: StubbedClass<JwtService>
  let dateService: StubbedClass<DateService>
  let app: INestApplication

  const now = uneDatetime().set({ second: 59, millisecond: 0 })

  before(async () => {
    app = await getApplicationWithStubbedDependencies()

    getDetailJeuneQueryHandler = app.get(GetDetailJeuneQueryHandler)
    getConseillersJeuneQueryHandler = app.get(GetConseillersJeuneQueryHandler)
    transfererJeunesConseillerCommandHandler = app.get(
      TransfererJeunesConseillerCommandHandler
    )
    deleteJeuneInactifCommandHandler = app.get(DeleteJeuneInactifCommandHandler)
    deleteJeuneCommandHandler = app.get(DeleteJeuneCommandHandler)
    supprimerCompteInviteCommandHandler = app.get(
      SupprimerCompteInviteCommandHandler
    )
    getJeuneHomeSuiviQueryHandler = app.get(GetJeuneHomeAgendaQueryHandler)
    getJeuneHomeActionsQueryHandler = app.get(GetJeuneHomeActionsQueryHandler)
    updateJeuneConfigurationApplicationCommandHandler = app.get(
      UpdateJeuneConfigurationApplicationCommandHandler
    )
    archiverJeuneCommandHandler = app.get(ArchiverJeuneCommandHandler)
    updateJeunePreferencesCommandHandler = app.get(
      UpdateJeunePreferencesCommandHandler
    )
    getPreferencesJeuneQueryHandler = app.get(GetPreferencesJeuneQueryHandler)
    getFonctionnalitesJeuneQueryHandler = app.get(
      GetFonctionnalitesJeuneQueryHandler
    )
    getCommunicationsJeuneQueryHandler = app.get(
      GetCommunicationsJeuneQueryHandler
    )
    getCGUJeuneQueryHandler = app.get(GetCGUJeuneQueryHandler)
    rechercherMessageQueryHandler = app.get(RechercherMessageQueryHandler)
    getComptageJeuneQueryHandler = app.get(GetComptageJeuneQueryHandler)
    changerStatutTachePlanActionCommandHandler = app.get(
      ChangerStatutTachePlanActionCommandHandler
    )
    reprendreCompteInviteCommandHandler = app.get(
      ReprendreCompteInviteCommandHandler
    )
    supprimerTachePlanActionCommandHandler = app.get(
      SupprimerTachePlanActionCommandHandler
    )
    recupererQuestionnaireQueryHandler = app.get(
      RecupererQuestionnaireQueryHandler
    )
    genererPlanActionCommandHandler = app.get(GenererPlanActionCommandHandler)
    creerExplorationOrientationCommandHandler = app.get(
      CreerExplorationOrientationCommandHandler
    )
    deciderPropositionOrientationCommandHandler = app.get(
      DeciderPropositionOrientationCommandHandler
    )
    getMetiersFavorisOrientationQueryHandler = app.get(
      GetMetiersFavorisOrientationQueryHandler
    )
    retirerMetierFavoriOrientationCommandHandler = app.get(
      RetirerMetierFavoriOrientationCommandHandler
    )

    jwtService = app.get(JwtService)
    dateService = app.get(DateService)
    dateService.now.returns(now)
  })

  beforeEach(() => {
    jwtService.verifyTokenAndGetJwt.resolves(unJwtPayloadValide())
  })

  describe('POST /jeunes/transferer', () => {
    const payload: TransfererConseillerPayload = {
      idConseillerSource: '1',
      idConseillerCible: '2',
      idsJeune: ['1']
    }
    it('transfere les jeunes de manière permanente', async () => {
      // Given
      transfererJeunesConseillerCommandHandler.execute.resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .post('/jeunes/transferer')
        .set('authorization', unHeaderAuthorization())
        .send(payload)
        .expect(HttpStatus.OK)

      expect(
        transfererJeunesConseillerCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idConseillerSource: '1',
          idConseillerCible: '2',
          idsJeunes: ['1'],
          estTemporaire: false,
          provenanceUtilisateur: Authentification.Type.CONSEILLER
        },
        unUtilisateurDecode()
      )
    })

    it('transfere les jeunes de manière temporaire', async () => {
      // Given
      transfererJeunesConseillerCommandHandler.execute.resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .post('/jeunes/transferer')
        .set('authorization', unHeaderAuthorization())
        .send({ ...payload, estTemporaire: true })
        .expect(HttpStatus.OK)

      expect(
        transfererJeunesConseillerCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idConseillerSource: '1',
          idConseillerCible: '2',
          idsJeunes: ['1'],
          estTemporaire: true,
          provenanceUtilisateur: Authentification.Type.CONSEILLER
        },
        unUtilisateurDecode()
      )
    })

    it("renvoie un code 403 si l'utilisateur n'est pas superviseur", async () => {
      // Given
      transfererJeunesConseillerCommandHandler.execute.resolves(
        failure(new DroitsInsuffisants())
      )

      // When - Then
      await request(app.getHttpServer())
        .post('/jeunes/transferer')
        .send(payload)
        .set('authorization', unHeaderAuthorization())
        .expect(HttpStatus.FORBIDDEN)
    })

    it("renvoie un code 400 si un jeune n'est pas lié au conseiller", async () => {
      // Given
      transfererJeunesConseillerCommandHandler.execute.resolves(
        failure(new MauvaiseCommandeError('jeunes invalides'))
      )

      // When - Then
      await request(app.getHttpServer())
        .post('/jeunes/transferer')
        .send(payload)
        .set('authorization', unHeaderAuthorization())
        .expect(HttpStatus.BAD_REQUEST)
    })

    ensureUserAuthenticationFailsIfInvalid('post', '/jeunes/transferer')
  })

  describe('GET /jeunes/:idJeune', () => {
    const idJeune = '1'
    it('renvoie le jeune quand il existe', async () => {
      // Given
      getDetailJeuneQueryHandler.execute.resolves(
        success(unDetailJeuneQueryModel())
      )

      // When
      await request(app.getHttpServer())
        .get(`/jeunes/${idJeune}`)
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.OK)

      expect(getDetailJeuneQueryHandler.execute).to.have.been.calledWithExactly(
        {
          idJeune
        },
        unUtilisateurDecode()
      )
    })
    it("renvoie une 404 quand le jeune n'existe pas", async () => {
      // Given
      getDetailJeuneQueryHandler.execute.resolves(
        failure(new NonTrouveError('Jeune', idJeune))
      )

      // When - Then
      await request(app.getHttpServer())
        .get(`/jeunes/${idJeune}`)
        .set('authorization', unHeaderAuthorization())
        .expect(HttpStatus.NOT_FOUND)

      expect(getDetailJeuneQueryHandler.execute).to.have.been.calledWithExactly(
        {
          idJeune
        },
        unUtilisateurDecode()
      )
    })
    ensureUserAuthenticationFailsIfInvalid('get', '/jeunes/1')
  })

  describe('GET /jeunes/:idJeune/conseillers', () => {
    const idJeune = '1'
    it("renvoie l'historique des conseillers quand il existe", async () => {
      // Given
      getConseillersJeuneQueryHandler.execute.resolves(success([]))

      // When
      await request(app.getHttpServer())
        .get(`/jeunes/${idJeune}/conseillers`)
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.OK)
        .expect([])
      expect(
        getConseillersJeuneQueryHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idJeune
        },
        unUtilisateurDecode()
      )
    })
    it("renvoit une 404 quand le jeune n'existe pas", async () => {
      // Given
      getConseillersJeuneQueryHandler.execute.resolves(
        failure(new NonTrouveError('Jeune', idJeune))
      )

      // When
      await request(app.getHttpServer())
        .get(`/jeunes/${idJeune}/conseillers`)
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.NOT_FOUND)
      expect(
        getConseillersJeuneQueryHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idJeune
        },
        unUtilisateurDecode()
      )
    })
    ensureUserAuthenticationFailsIfInvalid('get', '/jeunes/1/conseillers')
  })

  describe('DELETE /jeunes/:idJeune', () => {
    it("supprime le jeune inactif quand t'es conseiller", async () => {
      //Given
      deleteJeuneInactifCommandHandler.execute.resolves(emptySuccess())

      //When
      await request(app.getHttpServer())
        .delete(`/jeunes/id-jeune`)
        .set('authorization', unHeaderAuthorization())
        //Then
        .expect(HttpStatus.NO_CONTENT)

      expect(
        deleteJeuneInactifCommandHandler.execute
      ).to.have.be.calledWithExactly(
        {
          idConseiller: 'bcd60403-5f10-4a16-a660-2099d79ebd66',
          idJeune: 'id-jeune'
        },
        unUtilisateurDecode()
      )
    })

    it("supprime le jeune quand t'es jeune", async () => {
      //Given
      jwtService.verifyTokenAndGetJwt.resolves(unJwtPayloadValideJeunePE())
      deleteJeuneCommandHandler.execute.resolves(emptySuccess())

      //When
      await request(app.getHttpServer())
        .delete(`/jeunes/id-jeune`)
        .set('authorization', unHeaderAuthorization())
        //Then
        .expect(HttpStatus.NO_CONTENT)

      expect(deleteJeuneCommandHandler.execute).to.have.be.calledWith({
        idJeune: 'id-jeune'
      })
      expect(
        supprimerCompteInviteCommandHandler.execute
      ).not.to.have.been.called()
    })

    it("supprime le compte invité quand t'es invité", async () => {
      //Given
      jwtService.verifyTokenAndGetJwt.resolves(unJwtPayloadValideInvite())
      supprimerCompteInviteCommandHandler.execute.resolves(emptySuccess())

      //When
      await request(app.getHttpServer())
        .delete(`/jeunes/id-jeune`)
        .set('authorization', unHeaderAuthorization())
        //Then
        .expect(HttpStatus.NO_CONTENT)

      expect(supprimerCompteInviteCommandHandler.execute).to.have.be.calledWith(
        {
          idJeune: 'id-jeune'
        }
      )
      expect(deleteJeuneCommandHandler.execute).not.to.have.been.called()
    })

    it("renvoie une 403 si l'utilisateur n'a pas les droits", async () => {
      //Given
      deleteJeuneInactifCommandHandler.execute.resolves(
        failure(new DroitsInsuffisants())
      )

      //When
      await request(app.getHttpServer())
        .delete(`/jeunes/id-jeune`)
        .set('authorization', unHeaderAuthorization())
        //Then
        .expect(HttpStatus.FORBIDDEN)
    })

    it("renvoie une 404 si une ressource n'existe pas", async () => {
      //Given
      deleteJeuneInactifCommandHandler.execute.resolves(
        failure(new NonTrouveError('Whenever', 'wherever'))
      )

      //When
      await request(app.getHttpServer())
        .delete(`/jeunes/id-jeune`)
        .set('authorization', unHeaderAuthorization())
        //Then
        .expect(HttpStatus.NOT_FOUND)
    })

    it("renvoie une 403 si le jeune n'est pas lié à l'utilisateur", async () => {
      //Given
      deleteJeuneInactifCommandHandler.execute.resolves(
        failure(new JeuneNonLieAuConseillerError('whenever', 'wherever'))
      )

      //When
      await request(app.getHttpServer())
        .delete(`/jeunes/id-jeune`)
        .set('authorization', unHeaderAuthorization())
        //Then
        .expect(HttpStatus.FORBIDDEN)
    })

    it('renvoie une 403 si le jeune est actif', async () => {
      //Given
      deleteJeuneInactifCommandHandler.execute.resolves(
        failure(new JeunePasInactifError('whenever'))
      )

      //When
      await request(app.getHttpServer())
        .delete(`/jeunes/id-jeune`)
        .set('authorization', unHeaderAuthorization())
        //Then
        .expect(HttpStatus.FORBIDDEN)
    })

    it("renvoie une erreur 500 s'il se passe qqch d'imprévu", async () => {
      //Given
      deleteJeuneInactifCommandHandler.execute.resolves(
        failure(
          new (class implements DomainError {
            readonly code = 'WHATEVER'
            readonly message = 'whatever'
          })()
        )
      )

      //When
      await request(app.getHttpServer())
        .delete(`/jeunes/id-jeune`)
        .set('authorization', unHeaderAuthorization())
        //Then
        .expect(HttpStatus.INTERNAL_SERVER_ERROR)
    })

    ensureUserAuthenticationFailsIfInvalid('delete', '/jeunes/whatever')
  })

  describe('POST /jeunes/:idJeune/archiver', () => {
    it('archive le jeune', async () => {
      //Given
      archiverJeuneCommandHandler.execute
        .withArgs({
          idJeune: 'id-jeune',
          motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE,
          dateFinAccompagnement: DateTime.fromISO('2024-10-25T11:42:16.238Z', {
            setZone: true
          }),
          commentaire: undefined
        })
        .resolves(emptySuccess())

      //When
      await request(app.getHttpServer())
        .post(`/jeunes/id-jeune/archiver`)
        .set('authorization', unHeaderAuthorization())
        .send({
          motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE,
          dateFinAccompagnement: '2024-10-25T11:42:16.238Z'
        })
        //Then
        .expect(HttpStatus.NO_CONTENT)
    })

    it("renvoie une 403 si l'utilisateur n'a pas les droits", async () => {
      //Given
      archiverJeuneCommandHandler.execute.resolves(
        failure(new DroitsInsuffisants())
      )

      //When
      await request(app.getHttpServer())
        .post(`/jeunes/id-jeune/archiver`)
        .set('authorization', unHeaderAuthorization())
        .send({
          motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE
        })
        //Then
        .expect(HttpStatus.FORBIDDEN)
    })

    it('renvoie une 400 si motif non fourni', async () => {
      //Given
      archiverJeuneCommandHandler.execute.resolves(emptySuccess())

      //When
      await request(app.getHttpServer())
        .post(`/jeunes/id-jeune/archiver`)
        .set('authorization', unHeaderAuthorization())
        .send({})
        //Then
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('renvoie une 400 si motif Autre sans commentaire', async () => {
      //Given
      archiverJeuneCommandHandler.execute.resolves(emptySuccess())

      //When
      await request(app.getHttpServer())
        .post(`/jeunes/id-jeune/archiver`)
        .set('authorization', unHeaderAuthorization())
        .send({
          motif: ArchiveJeune.MotifSuppression.AUTRE
        })
        //Then
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('renvoie une 204 si motif Autre avec commentaire', async () => {
      //Given
      archiverJeuneCommandHandler.execute.resolves(emptySuccess())

      //When
      await request(app.getHttpServer())
        .post(`/jeunes/id-jeune/archiver`)
        .set('authorization', unHeaderAuthorization())
        .send({
          motif: ArchiveJeune.MotifSuppression.AUTRE,
          commentaire: 'test'
        })
        //Then
        .expect(HttpStatus.NO_CONTENT)
    })

    ensureUserAuthenticationFailsIfInvalid('post', '/jeunes/whatever/archiver')
  })

  describe('GET /jeunes/:idJeune/home/actions', () => {
    const idJeune = '1'
    it('retourne la home action du jeune', async () => {
      // Given
      jwtService.verifyTokenAndGetJwt.resolves(unJwtPayloadValide())
      getJeuneHomeActionsQueryHandler.execute
        .withArgs(
          {
            idJeune
          },
          unUtilisateurDecode()
        )
        .resolves({
          actions: []
        })

      // When
      await request(app.getHttpServer())
        .get(`/jeunes/${idJeune}/home/actions`)
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect({ actions: [] })
    })
    ensureUserAuthenticationFailsIfInvalid('get', '/jeunes/1/home/actions')
  })

  describe('GET /jeunes/:idJeune/home/agenda', () => {
    const idJeune = '1'
    const maintenant = '2022-08-17T12:00:30+02:00'
    const queryModel: JeuneHomeAgendaQueryModel = {
      actions: [
        enleverLesUndefined(uneActionQueryModel()),
        enleverLesUndefined(uneActionQueryModel())
      ],
      rendezVous: [],
      sessionsMilo: [],
      metadata: {
        actionsEnRetard: 2,
        dateDeFin: new Date(maintenant),
        dateDeDebut: new Date(maintenant)
      }
    }
    it('retourne la home agenda du jeune quand tout se passe bien', async () => {
      // Given
      const token = 'token'
      jwtService.verifyTokenAndGetJwt.resolves(unJwtPayloadValide())
      getJeuneHomeSuiviQueryHandler.execute
        .withArgs(
          { idJeune, maintenant, accessToken: token },
          unUtilisateurDecode()
        )
        .resolves(success(queryModel))

      // When
      await request(app.getHttpServer())
        .get(
          `/jeunes/${idJeune}/home/agenda?maintenant=2022-08-17T12%3A00%3A30%2B02%3A00`
        )
        .set('authorization', `bearer ${token}`)
        // Then
        .expect({
          actions: queryModel.actions,
          rendezVous: queryModel.rendezVous,
          sessionsMilo: queryModel.sessionsMilo,
          metadata: {
            actionsEnRetard: 2,
            dateDeFin: '2022-08-17T10:00:30.000Z',
            dateDeDebut: '2022-08-17T10:00:30.000Z'
          }
        })
    })
    it("rejette quand la date n'est pas au bon format", async () => {
      // Given
      jwtService.verifyTokenAndGetJwt.resolves(unJwtPayloadValide())

      // When
      await request(app.getHttpServer())
        .get(`/jeunes/${idJeune}/home/agenda?maintenant=30122022`)
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.BAD_REQUEST)
    })
    it('rejette quand la query est en erreur', async () => {
      // Given
      jwtService.verifyTokenAndGetJwt.resolves(unJwtPayloadValide())
      getJeuneHomeSuiviQueryHandler.execute.resolves(
        failure(new NonTrouveError(''))
      )

      // When
      await request(app.getHttpServer())
        .get(
          `/jeunes/${idJeune}/home/agenda?maintenant=2022-08-17T12%3A00%3A30%2B02%3A00`
        )
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.NOT_FOUND)
    })

    ensureUserAuthenticationFailsIfInvalid(
      'get',
      '/jeunes/1/home/agenda?maintenant=2022-08-17T12%3A00%3A30%2B02%3A00'
    )
  })
  describe('GET /jeunes/:idJeune/comptage', () => {
    it('retourne le comptage quand tout se passe bien', async () => {
      // Given
      const idJeune = '1'
      const result = {
        nbHeuresDeclarees: 0,
        nbHeuresValidees: 0,
        dateDerniereMiseAJour: uneDatetime().toISO()
      }
      getComptageJeuneQueryHandler.execute.resolves(success(result))

      // When
      await request(app.getHttpServer())
        .get(`/jeunes/${idJeune}/comptage`)
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.OK)
        .expect(result)

      expect(
        getComptageJeuneQueryHandler.execute
      ).to.have.been.calledOnceWithExactly(
        {
          idJeune,
          accessToken: 'coucou'
        },
        unUtilisateurDecode()
      )
    })

    ensureUserAuthenticationFailsIfInvalid('get', '/jeunes/1/comptage')
  })

  describe('PUT /jeunes/:idJeune/configuration-application', () => {
    const idJeune = '1'
    const payload: UpdateConfigurationInput = {
      registration_token: 'token',
      fuseauHoraire: 'Europe/Paris'
    }

    describe("quand c'est en succès", () => {
      it("met à jour le token, la version de l'app, l'installation id et l'instance id", async () => {
        // Given
        jwtService.verifyTokenAndGetJwt.resolves(unJwtPayloadValide())
        updateJeuneConfigurationApplicationCommandHandler.execute
          .withArgs(
            {
              idJeune,
              pushNotificationToken: payload.registration_token,
              appVersion: 'coucou',
              installationId: 'xxx-xx-xxx',
              instanceId: 'yyy-yy-yyy',
              fuseauHoraire: 'Europe/Paris'
            },
            unUtilisateurDecode()
          )
          .resolves(emptySuccess())

        // When
        await request(app.getHttpServer())
          .put(`/jeunes/${idJeune}/configuration-application`)
          .set('authorization', unHeaderAuthorization())
          .set('x-appversion', 'coucou')
          .set('x-installationid', 'xxx-xx-xxx')
          .set('x-instanceid', 'yyy-yy-yyy')
          .send(payload)
          // Then
          .expect(HttpStatus.OK)
      })
      it("met à jour le token sans version de l'app", async () => {
        // Given
        jwtService.verifyTokenAndGetJwt.resolves(unJwtPayloadValide())
        updateJeuneConfigurationApplicationCommandHandler.execute
          .withArgs(
            {
              idJeune,
              pushNotificationToken: payload.registration_token,
              appVersion: undefined,
              installationId: undefined,
              instanceId: undefined,
              fuseauHoraire: 'Europe/Paris'
            },
            unUtilisateurDecode()
          )
          .resolves(emptySuccess())

        // When
        await request(app.getHttpServer())
          .put(`/jeunes/${idJeune}/configuration-application`)
          .set('authorization', unHeaderAuthorization())
          .send(payload)
          // Then
          .expect(HttpStatus.OK)
      })
      it('met à jour la configuration avec un registration_token vide sans renvoyer une 400', async () => {
        // Given
        const payloadAvecTokenVide: UpdateConfigurationInput = {
          registration_token: '',
          fuseauHoraire: 'Europe/Paris'
        }
        jwtService.verifyTokenAndGetJwt.resolves(unJwtPayloadValide())
        updateJeuneConfigurationApplicationCommandHandler.execute
          .withArgs(
            {
              idJeune,
              pushNotificationToken: undefined,
              appVersion: undefined,
              installationId: undefined,
              instanceId: undefined,
              fuseauHoraire: 'Europe/Paris'
            },
            unUtilisateurDecode()
          )
          .resolves(emptySuccess())

        // When
        await request(app.getHttpServer())
          .put(`/jeunes/${idJeune}/configuration-application`)
          .set('authorization', unHeaderAuthorization())
          .send(payloadAvecTokenVide)
          // Then
          .expect(HttpStatus.OK)
      })
    })

    describe('quand le payload est invalide', () => {
      it('renvoie une 400', async () => {
        // Given
        const payload: UpdateConfigurationInput = {
          registration_token: 'token',
          fuseauHoraire: 'Foo/Bar'
        }
        // When
        await request(app.getHttpServer())
          .put(`/jeunes/${idJeune}/configuration-application`)
          .set('authorization', unHeaderAuthorization())
          .set('x-appversion', 'coucou')
          .set('x-installationid', 'xxx-xx-xxx')
          .set('x-instanceid', 'yyy-yy-yyy')
          .send(payload)
          // Then
          .expect(HttpStatus.BAD_REQUEST)
      })
    })

    ensureUserAuthenticationFailsIfInvalid(
      'put',
      '/jeunes/1/configuration-application'
    )
  })

  describe('PUT /jeunes/:idJeune/preferences', () => {
    const idJeune = '1'
    const payload: UpdateJeunePreferencesPayload = {
      partageFavoris: false,
      alertesOffres: false,
      messages: false,
      creationActionConseiller: false,
      rendezVousSessions: false,
      actuMilo: false
    }

    describe("quand c'est en succès", () => {
      it('met à jour les préférences', async () => {
        // Given
        updateJeunePreferencesCommandHandler.execute.resolves(emptySuccess())

        // When
        await request(app.getHttpServer())
          .put(`/jeunes/${idJeune}/preferences`)
          .set('authorization', unHeaderAuthorization())
          .send(payload)
          // Then
          .expect(HttpStatus.OK)

        expect(
          updateJeunePreferencesCommandHandler.execute
        ).to.have.been.calledWithExactly(
          {
            idJeune,
            partageFavoris: false,
            alertesOffres: false,
            messages: false,
            creationActionConseiller: false,
            rendezVousSessions: false,
            rappelActions: undefined,
            actualitesMilo: false
          },
          unUtilisateurDecode()
        )
      })
    })

    ensureUserAuthenticationFailsIfInvalid('put', '/jeunes/1/preferences')
  })

  describe('GET /jeunes/:idJeune/preferences', () => {
    const idJeune = '1'

    describe("quand c'est en succès", () => {
      it('renvoie les préférences', async () => {
        // Given
        const queryModel: PreferencesJeuneQueryModel = {
          partageFavoris: true,
          alertesOffres: true,
          messages: true,
          creationActionConseiller: true,
          rendezVousSessions: true,
          rappelActions: true,
          actuMilo: true
        }
        getPreferencesJeuneQueryHandler.execute
          .withArgs(
            {
              idJeune
            },
            unUtilisateurDecode()
          )
          .resolves(success(queryModel))

        // When
        await request(app.getHttpServer())
          .get(`/jeunes/${idJeune}/preferences`)
          .set('authorization', unHeaderAuthorization())
          // Then
          .expect(HttpStatus.OK)
          .expect(queryModel)
      })
    })

    ensureUserAuthenticationFailsIfInvalid('get', '/jeunes/1/preferences')
  })

  describe('GET /jeunes/:idJeune/fonctionnalites', () => {
    const idJeune = '1'

    describe("quand c'est en succès", () => {
      it('renvoie les ids des fonctionnalités actives du jeune', async () => {
        // Given
        const queryModel: FonctionnalitesJeuneQueryModel = {
          fonctionnalites: ['PLAN_ACTION', 'PHASE_A']
        }
        getFonctionnalitesJeuneQueryHandler.execute
          .withArgs({ idJeune }, unUtilisateurDecode())
          .resolves(success(queryModel))

        // When
        await request(app.getHttpServer())
          .get(`/jeunes/${idJeune}/fonctionnalites`)
          .set('authorization', unHeaderAuthorization())
          // Then
          .expect(HttpStatus.OK)
          .expect(queryModel)
      })
    })

    ensureUserAuthenticationFailsIfInvalid('get', '/jeunes/1/fonctionnalites')
  })

  describe('GET /jeunes/:idJeune/cgu', () => {
    const idJeune = '1'

    it('renvoie la date de signature des CGU du jeune', async () => {
      // Given
      const queryModel: CGUJeuneQueryModel = {
        dateSignatureCGU: '2026-10-10T12:00:00.000Z'
      }
      getCGUJeuneQueryHandler.execute
        .withArgs({ idJeune }, unUtilisateurDecode())
        .resolves(success(queryModel))

      // When
      await request(app.getHttpServer())
        .get(`/jeunes/${idJeune}/cgu`)
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.OK)
        .expect(queryModel)
    })

    it("renvoie une 404 quand le jeune n'existe pas", async () => {
      // Given
      getCGUJeuneQueryHandler.execute
        .withArgs({ idJeune }, unUtilisateurDecode())
        .resolves(failure(new NonTrouveError('Jeune', idJeune)))

      // When
      await request(app.getHttpServer())
        .get(`/jeunes/${idJeune}/cgu`)
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.NOT_FOUND)
    })

    ensureUserAuthenticationFailsIfInvalid('get', '/jeunes/1/cgu')
  })

  describe('GET /jeunes/:idJeune/communications', () => {
    const idJeune = '1'

    describe("quand c'est en succès", () => {
      it('renvoie le message informatif du jeune', async () => {
        // Given
        const queryModel: CommunicationsJeuneQueryModel = {
          messageInformatif: {
            id: 3,
            titre: 'Titre',
            contenu: 'Contenu',
            cta: {
              label: 'Télécharger',
              urlAndroid: 'https://android',
              urlIos: 'https://ios'
            }
          }
        }
        getCommunicationsJeuneQueryHandler.execute
          .withArgs({ idJeune }, unUtilisateurDecode())
          .resolves(success(queryModel))

        // When
        await request(app.getHttpServer())
          .get(`/jeunes/${idJeune}/communications`)
          .set('authorization', unHeaderAuthorization())
          // Then
          .expect(HttpStatus.OK)
          .expect(queryModel)
      })
    })

    ensureUserAuthenticationFailsIfInvalid('get', '/jeunes/1/communications')
  })

  describe('GET /jeunes/:idJeune/messages', () => {
    const idJeune = '1'
    const query: RechercherMessageQuery = {
      recherche: 'rendez-vous',
      idBeneficiaire: idJeune
    }

    const payload: RechercherMessagePayload = {
      recherche: 'rendez-vous'
    }

    it('recherche une string dans une conversation', async () => {
      // Given
      const queryModel: ResultatsRechercheMessageQueryModel = {
        resultats: [
          {
            id: 'id-message',
            idConversation: 'id-conversation',
            message: {
              message: 'Nous avions rendez-vous à 16h',
              id: 'id-message',
              idConseiller: 'id-conseiller'
            },
            matches: [
              {
                match: [12, 22]
              }
            ]
          }
        ]
      }

      rechercherMessageQueryHandler.execute
        .withArgs(query)
        .resolves(success(queryModel))

      // When - Then
      await request(app.getHttpServer())
        .get(`/jeunes/${idJeune}/messages`)
        .query(payload)
        .set('authorization', unHeaderAuthorization())
        .expect(HttpStatus.OK)
        .expect(queryModel)

      expect(
        rechercherMessageQueryHandler.execute
      ).to.have.been.calledWithExactly(query, unUtilisateurDecode())

      rechercherMessageQueryHandler.execute.withArgs(query).resolves()
    })
  })

  describe('POST /jeunes/:idInvite/reprise-invite', () => {
    it('transmet le jeton du compte connecté au handler', async () => {
      // Given
      reprendreCompteInviteCommandHandler.execute.resolves(emptySuccess())

      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-invite/reprise-invite')
        .set('authorization', unHeaderAuthorization())
        .send({ jetonConnecte: 'jeton-connecte' })
        // Then
        .expect(HttpStatus.NO_CONTENT)

      expect(
        reprendreCompteInviteCommandHandler.execute
      ).to.have.been.calledWithExactly(
        { idInvite: 'id-invite', jetonConnecte: 'jeton-connecte' },
        unUtilisateurDecode()
      )
    })

    it('convertit le plan HTTP en PlanInvite du domaine (objectives→objectifs, actions→taches)', async () => {
      // Given
      reprendreCompteInviteCommandHandler.execute.resolves(emptySuccess())

      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-invite/reprise-invite')
        .set('authorization', unHeaderAuthorization())
        .send({
          jetonConnecte: 'jeton-connecte',
          plan: {
            id: 'd2705d6b-7802-4936-a594-a35a170871e5',
            objectives: [
              {
                id: '446451d5-ef7f-4214-b9a9-2a0dd8bb017f',
                titre: 'Trouver un emploi',
                theme: 'EMPLOI',
                actions: [
                  {
                    id: 'f29beca4-cded-4723-b8a6-87c9a927760a',
                    idSolution: 'solution-1',
                    terminee: true
                  }
                ]
              }
            ]
          }
        })
        // Then
        .expect(HttpStatus.NO_CONTENT)

      expect(
        reprendreCompteInviteCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idInvite: 'id-invite',
          jetonConnecte: 'jeton-connecte',
          plan: {
            id: 'd2705d6b-7802-4936-a594-a35a170871e5',
            objectifs: [
              {
                id: '446451d5-ef7f-4214-b9a9-2a0dd8bb017f',
                titre: 'Trouver un emploi',
                theme: 'EMPLOI',
                taches: [
                  {
                    id: 'f29beca4-cded-4723-b8a6-87c9a927760a',
                    idSolution: 'solution-1',
                    terminee: true
                  }
                ]
              }
            ]
          }
        },
        unUtilisateurDecode()
      )
    })

    it('convertit le questionnaire HTTP en réponses du domaine', async () => {
      // Given
      reprendreCompteInviteCommandHandler.execute.resolves(emptySuccess())

      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-invite/reprise-invite')
        .set('authorization', unHeaderAuthorization())
        .send({
          jetonConnecte: 'jeton-connecte',
          questionnaire: {
            situation: 'AUTRE',
            precisionAutre: 'En service civique',
            goals: ['ORIENTER'],
            obstacles: ['PAS_DE_PERMIS'],
            dateNaissance: '2005-03-14',
            habitation: { codeInsee: '75056', nom: 'Paris' },
            villeRecherche: null,
            domaine: 'Informatique',
            domaineInconnu: true,
            rayonKm: 10
          }
        })
        // Then
        .expect(HttpStatus.NO_CONTENT)

      expect(
        reprendreCompteInviteCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idInvite: 'id-invite',
          jetonConnecte: 'jeton-connecte',
          questionnaire: {
            situation: 'AUTRE',
            precisionSituation: 'En service civique',
            besoins: ['ORIENTER'],
            contraintes: ['PAS_DE_PERMIS'],
            dateNaissance: DateTime.fromISO('2005-03-14', { setZone: true }),
            communeResidence: { codeInsee: '75056', nom: 'Paris' },
            domaineProfessionnelVise: 'Informatique',
            domaineProfessionnelInconnu: true,
            rayonKm: 10
          }
        },
        unUtilisateurDecode()
      )
    })

    it("considère le domaine connu quand le questionnaire n'envoie pas domaineInconnu", async () => {
      // Given
      reprendreCompteInviteCommandHandler.execute.resolves(emptySuccess())

      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-invite/reprise-invite')
        .set('authorization', unHeaderAuthorization())
        .send({
          jetonConnecte: 'jeton-connecte',
          questionnaire: { situation: 'LYCEE', goals: ['ALTERNANCE'] }
        })
        // Then
        .expect(HttpStatus.NO_CONTENT)

      expect(
        reprendreCompteInviteCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idInvite: 'id-invite',
          jetonConnecte: 'jeton-connecte',
          questionnaire: {
            situation: 'LYCEE',
            besoins: ['ALTERNANCE'],
            contraintes: [],
            domaineProfessionnelInconnu: false
          }
        },
        unUtilisateurDecode()
      )
    })

    it('renvoie 400 si le questionnaire est invalide', async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-invite/reprise-invite')
        .set('authorization', unHeaderAuthorization())
        .send({
          jetonConnecte: 'jeton-connecte',
          questionnaire: { situation: 'EN_RECHERCHE', goals: [] }
        })
        // Then
        .expect(HttpStatus.BAD_REQUEST)

      expect(
        reprendreCompteInviteCommandHandler.execute
      ).not.to.have.been.called()
    })

    it('accepte un plan de 80 objectifs dont un de 300 actions', async () => {
      // Given
      reprendreCompteInviteCommandHandler.execute.resolves(emptySuccess())
      const uneAction = (): object => ({
        id: randomUUID(),
        idSolution: 'solution-1',
        terminee: false
      })
      const objectives = Array.from({ length: 80 }, (_, index) => ({
        id: randomUUID(),
        titre: 'Objectif',
        theme: 'EMPLOI',
        actions: Array.from({ length: index === 0 ? 300 : 1 }, uneAction)
      }))

      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-invite/reprise-invite')
        .set('authorization', unHeaderAuthorization())
        .send({
          jetonConnecte: 'jeton-connecte',
          plan: { id: randomUUID(), objectives }
        })
        // Then
        .expect(HttpStatus.NO_CONTENT)
    })

    it('renvoie 400 sans jeton du compte connecté', async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-invite/reprise-invite')
        .set('authorization', unHeaderAuthorization())
        .send({})
        // Then
        .expect(HttpStatus.BAD_REQUEST)

      expect(
        reprendreCompteInviteCommandHandler.execute
      ).not.to.have.been.called()
    })

    it("renvoie 400 si le theme n'est ni un Besoin ni une Contrainte", async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-invite/reprise-invite')
        .set('authorization', unHeaderAuthorization())
        .send({
          jetonConnecte: 'jeton-connecte',
          plan: {
            id: 'c242d2de-bcf2-412a-9953-758310cdd038',
            objectives: [
              {
                id: '55058e3a-a732-4b20-a19b-df87054b16c1',
                titre: 'Objectif',
                theme: 'THEME_INVALIDE',
                actions: []
              }
            ]
          }
        })
        // Then
        .expect(HttpStatus.BAD_REQUEST)

      expect(
        reprendreCompteInviteCommandHandler.execute
      ).not.to.have.been.called()
    })
  })

  describe('PATCH /jeunes/:idJeune/plan-action/taches/:idTache', () => {
    const idTache = '11111111-1111-1111-1111-111111111111'

    it('transmet la déclaration au handler', async () => {
      // Given
      changerStatutTachePlanActionCommandHandler.execute.resolves(
        emptySuccess()
      )

      // When
      await request(app.getHttpServer())
        .patch(`/jeunes/id-jeune/plan-action/taches/${idTache}`)
        .set('authorization', unHeaderAuthorization())
        .send({
          terminee: true,
          date: '2026-09-30T00:00:00+02:00',
          commentaire: "J'ai refait mon CV"
        })
        // Then
        .expect(HttpStatus.NO_CONTENT)

      expect(
        changerStatutTachePlanActionCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idJeune: 'id-jeune',
          idTache,
          terminee: true,
          date: DateTime.fromISO('2026-09-30T00:00:00+02:00', {
            setZone: true
          }),
          commentaire: "J'ai refait mon CV",
          accessToken: 'coucou'
        },
        unUtilisateurDecode()
      )
    })

    it('transmet une décoche sans date ni commentaire', async () => {
      // Given
      changerStatutTachePlanActionCommandHandler.execute.resolves(
        emptySuccess()
      )

      // When
      await request(app.getHttpServer())
        .patch(`/jeunes/id-jeune/plan-action/taches/${idTache}`)
        .set('authorization', unHeaderAuthorization())
        .send({ terminee: false })
        // Then
        .expect(HttpStatus.NO_CONTENT)

      expect(
        changerStatutTachePlanActionCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idJeune: 'id-jeune',
          idTache,
          terminee: false,
          date: undefined,
          commentaire: undefined,
          accessToken: 'coucou'
        },
        unUtilisateurDecode()
      )
    })

    it("rejette une date qui n'est pas une date ISO", async () => {
      // When
      await request(app.getHttpServer())
        .patch(`/jeunes/id-jeune/plan-action/taches/${idTache}`)
        .set('authorization', unHeaderAuthorization())
        .send({ terminee: true, date: 'hier' })
        // Then
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('rejette une date sans décalage', async () => {
      for (const date of ['2026-10-02', '2026-10-02T00:30:00.000']) {
        // When
        await request(app.getHttpServer())
          .patch(`/jeunes/id-jeune/plan-action/taches/${idTache}`)
          .set('authorization', unHeaderAuthorization())
          .send({ terminee: true, date })
          // Then
          .expect(HttpStatus.BAD_REQUEST)
      }
    })

    it('rejette un commentaire de plus de 1024 caractères', async () => {
      // When
      await request(app.getHttpServer())
        .patch(`/jeunes/id-jeune/plan-action/taches/${idTache}`)
        .set('authorization', unHeaderAuthorization())
        .send({
          terminee: true,
          date: '2026-09-30T00:00:00+02:00',
          commentaire: 'a'.repeat(1025)
        })
        // Then
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('rejette un payload sans statut', async () => {
      // When
      await request(app.getHttpServer())
        .patch(`/jeunes/id-jeune/plan-action/taches/${idTache}`)
        .set('authorization', unHeaderAuthorization())
        .send({})
        // Then
        .expect(HttpStatus.BAD_REQUEST)
    })

    it("rejette un identifiant de tâche qui n'est pas un UUID", async () => {
      // When
      await request(app.getHttpServer())
        .patch('/jeunes/id-jeune/plan-action/taches/pas-un-uuid')
        .set('authorization', unHeaderAuthorization())
        .send({ terminee: true })
        // Then
        .expect(HttpStatus.BAD_REQUEST)
    })

    ensureUserAuthenticationFailsIfInvalid(
      'patch',
      `/jeunes/id-jeune/plan-action/taches/${idTache}`
    )
  })

  describe('DELETE /jeunes/:idJeune/plan-action/taches/:idTache', () => {
    const idTache = '11111111-1111-1111-1111-111111111111'

    it('supprime la tâche', async () => {
      // Given
      supprimerTachePlanActionCommandHandler.execute.resolves(emptySuccess())

      // When
      await request(app.getHttpServer())
        .delete(`/jeunes/id-jeune/plan-action/taches/${idTache}`)
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.NO_CONTENT)

      expect(
        supprimerTachePlanActionCommandHandler.execute
      ).to.have.been.calledWithExactly(
        { idJeune: 'id-jeune', idTache },
        unUtilisateurDecode()
      )
    })

    ensureUserAuthenticationFailsIfInvalid(
      'delete',
      `/jeunes/id-jeune/plan-action/taches/${idTache}`
    )
  })

  describe('POST /jeunes/:idJeune/plan-action', () => {
    const commandeSansReponsesOptionnelles = {
      idJeune: 'id-jeune',
      situation: Questionnaire.Situation.LYCEE,
      precisionSituation: undefined,
      besoins: [Questionnaire.Besoin.ALTERNANCE],
      contraintes: [],
      dateNaissance: undefined,
      domaineProfessionnelVise: undefined,
      domaineProfessionnelInconnu: false,
      communeResidence: undefined,
      communeRecherche: undefined,
      rayonKm: undefined
    }

    beforeEach(() => {
      genererPlanActionCommandHandler.execute.resolves(
        success({ id: 'plan-1', objectives: [] })
      )
    })

    it('génère le plan sans ville de recherche ni rayon', async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-jeune/plan-action')
        .set('authorization', unHeaderAuthorization())
        .send({
          situation: 'LYCEE',
          goals: ['ALTERNANCE'],
          domaineInconnu: false
        })
        // Then
        .expect(HttpStatus.CREATED)

      expect(
        genererPlanActionCommandHandler.execute
      ).to.have.been.calledWithExactly(
        commandeSansReponsesOptionnelles,
        unUtilisateurDecode()
      )
    })

    it('génère le plan quand la ville de recherche et le rayon valent null', async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-jeune/plan-action')
        .set('authorization', unHeaderAuthorization())
        .send({
          situation: 'LYCEE',
          goals: ['ALTERNANCE'],
          domaineInconnu: false,
          habitation: null,
          villeRecherche: null,
          rayonKm: null
        })
        // Then
        .expect(HttpStatus.CREATED)

      expect(
        genererPlanActionCommandHandler.execute
      ).to.have.been.calledWithExactly(
        commandeSansReponsesOptionnelles,
        unUtilisateurDecode()
      )
    })

    it('transmet la précision de la situation autre', async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-jeune/plan-action')
        .set('authorization', unHeaderAuthorization())
        .send({
          situation: 'AUTRE',
          precisionAutre: 'En service civique',
          goals: ['ALTERNANCE'],
          domaineInconnu: false
        })
        // Then
        .expect(HttpStatus.CREATED)

      expect(
        genererPlanActionCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          ...commandeSansReponsesOptionnelles,
          situation: Questionnaire.Situation.AUTRE,
          precisionSituation: 'En service civique'
        },
        unUtilisateurDecode()
      )
    })

    it('transmet que le jeune ne connaît pas son domaine', async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-jeune/plan-action')
        .set('authorization', unHeaderAuthorization())
        .send({
          situation: 'LYCEE',
          goals: ['ALTERNANCE'],
          domaineInconnu: true
        })
        // Then
        .expect(HttpStatus.CREATED)

      expect(
        genererPlanActionCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          ...commandeSansReponsesOptionnelles,
          domaineProfessionnelInconnu: true
        },
        unUtilisateurDecode()
      )
    })

    it("considère le domaine connu quand l'app n'envoie pas domaineInconnu", async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-jeune/plan-action')
        .set('authorization', unHeaderAuthorization())
        .send({ situation: 'LYCEE', goals: ['ALTERNANCE'] })
        // Then
        .expect(HttpStatus.CREATED)

      expect(
        genererPlanActionCommandHandler.execute
      ).to.have.been.calledWithExactly(
        commandeSansReponsesOptionnelles,
        unUtilisateurDecode()
      )
    })

    it("génère le plan quand le jeune n'a coché qu'un frein", async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-jeune/plan-action')
        .set('authorization', unHeaderAuthorization())
        .send({
          situation: 'LYCEE',
          goals: [],
          obstacles: ['PAS_DE_PERMIS'],
          domaineInconnu: false
        })
        // Then
        .expect(HttpStatus.CREATED)

      expect(
        genererPlanActionCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          ...commandeSansReponsesOptionnelles,
          besoins: [],
          contraintes: [Questionnaire.Contrainte.PAS_DE_PERMIS]
        },
        unUtilisateurDecode()
      )
    })

    it("renvoie 400 quand domaineInconnu n'est pas un booléen", async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-jeune/plan-action')
        .set('authorization', unHeaderAuthorization())
        .send({
          situation: 'LYCEE',
          goals: ['ALTERNANCE'],
          domaineInconnu: 'oui'
        })
        // Then
        .expect(HttpStatus.BAD_REQUEST)

      expect(genererPlanActionCommandHandler.execute).not.to.have.been.called()
    })

    ensureUserAuthenticationFailsIfInvalid(
      'post',
      '/jeunes/id-jeune/plan-action'
    )
  })

  describe('GET /jeunes/:idJeune/questionnaire', () => {
    it('renvoie le questionnaire du jeune', async () => {
      // Given
      const questionnaire = {
        situation: Questionnaire.Situation.LYCEE,
        goals: [Questionnaire.Besoin.ALTERNANCE],
        obstacles: [],
        domaineInconnu: false
      }
      recupererQuestionnaireQueryHandler.execute
        .withArgs({ idJeune: 'id-jeune' }, unUtilisateurDecode())
        .resolves(success(questionnaire))

      // When
      await request(app.getHttpServer())
        .get('/jeunes/id-jeune/questionnaire')
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.OK)
        .expect(questionnaire)
    })

    it("renvoie 404 quand le jeune n'a pas de questionnaire", async () => {
      // Given
      recupererQuestionnaireQueryHandler.execute.resolves(
        failure(new NonTrouveError('Questionnaire', 'id-jeune'))
      )

      // When
      await request(app.getHttpServer())
        .get('/jeunes/id-jeune/questionnaire')
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.NOT_FOUND)
    })

    ensureUserAuthenticationFailsIfInvalid(
      'get',
      '/jeunes/id-jeune/questionnaire'
    )
  })

  describe('POST /jeunes/:idJeune/orientation/explorations', () => {
    const exploration: ExplorationOrientationQueryModel = {
      id: '11111111-1111-1111-1111-111111111111',
      propositions: [
        {
          id: '22222222-2222-2222-2222-222222222222',
          ordre: 1,
          codeRome: 'D1102',
          libelle: 'Boulanger / Boulangère',
          definition: 'Le Boulanger, artisan essentiel…\nPrépare le pain',
          accesEmploi: null,
          contextesTravail: [
            {
              categorie: 'HORAIRE_ET_DUREE_TRAVAIL',
              libelle: 'Travail de nuit'
            }
          ],
          raisons: [{ codeCentreInteret: '27', libelle: 'Cuisiner' }],
          lienMetierScope:
            'https://candidat.francetravail.fr/metierscope/fiche-metier/D1102'
        }
      ]
    }

    beforeEach(() => {
      creerExplorationOrientationCommandHandler.execute.reset()
      creerExplorationOrientationCommandHandler.execute.resolves(
        success(exploration)
      )
    })

    it("crée l'exploration et renvoie les propositions", async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-jeune/orientation/explorations')
        .set('authorization', unHeaderAuthorization())
        .send({ codesCentreInteret: ['27', '14', '17'] })
        // Then
        .expect(HttpStatus.CREATED)
        .expect(exploration)

      expect(
        creerExplorationOrientationCommandHandler.execute
      ).to.have.been.calledOnceWithExactly(
        { idJeune: 'id-jeune', codesCentreInteret: ['27', '14', '17'] },
        unUtilisateurDecode()
      )
    })

    it("renvoie 400 quand les centres d'intérêt ne sont pas un tableau", async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-jeune/orientation/explorations')
        .set('authorization', unHeaderAuthorization())
        .send({ codesCentreInteret: '27' })
        // Then
        .expect(HttpStatus.BAD_REQUEST)

      expect(
        creerExplorationOrientationCommandHandler.execute
      ).not.to.have.been.called()
    })

    it("renvoie 400 quand un centre d'intérêt n'est pas une chaîne", async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-jeune/orientation/explorations')
        .set('authorization', unHeaderAuthorization())
        .send({ codesCentreInteret: ['27', 14, '17'] })
        // Then
        .expect(HttpStatus.BAD_REQUEST)

      expect(
        creerExplorationOrientationCommandHandler.execute
      ).not.to.have.been.called()
    })

    it("renvoie 400 quand un centre d'intérêt est vide", async () => {
      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-jeune/orientation/explorations')
        .set('authorization', unHeaderAuthorization())
        .send({ codesCentreInteret: ['27', '', '17'] })
        // Then
        .expect(HttpStatus.BAD_REQUEST)

      expect(
        creerExplorationOrientationCommandHandler.execute
      ).not.to.have.been.called()
    })

    it("renvoie 400 quand il y a plus de centres d'intérêt que de pastilles", async () => {
      // Given
      const trop = Array.from(
        { length: CODES_CENTRES_INTERET_DES_PASTILLES.length + 1 },
        (_, index) => String(index)
      )

      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-jeune/orientation/explorations')
        .set('authorization', unHeaderAuthorization())
        .send({ codesCentreInteret: trop })
        // Then
        .expect(HttpStatus.BAD_REQUEST)

      expect(
        creerExplorationOrientationCommandHandler.execute
      ).not.to.have.been.called()
    })

    it('renvoie 400 quand le handler refuse les entrées', async () => {
      // Given
      creerExplorationOrientationCommandHandler.execute.resolves(
        failure(new MauvaiseCommandeError("Centre d'intérêt inconnu : 999"))
      )

      // When
      await request(app.getHttpServer())
        .post('/jeunes/id-jeune/orientation/explorations')
        .set('authorization', unHeaderAuthorization())
        .send({ codesCentreInteret: ['27', '14', '999'] })
        // Then
        .expect(HttpStatus.BAD_REQUEST)
    })

    ensureUserAuthenticationFailsIfInvalid(
      'post',
      '/jeunes/id-jeune/orientation/explorations'
    )
  })

  describe('PUT /jeunes/:idJeune/orientation/explorations/:idExploration/propositions/:idProposition', () => {
    const idExploration = '11111111-1111-1111-1111-111111111111'
    const idProposition = '22222222-2222-2222-2222-222222222222'
    const route = `/jeunes/id-jeune/orientation/explorations/${idExploration}/propositions/${idProposition}`

    beforeEach(() => {
      deciderPropositionOrientationCommandHandler.execute.reset()
      deciderPropositionOrientationCommandHandler.execute.resolves(
        success({ resultat: null })
      )
    })

    it('enregistre la décision', async () => {
      // When
      await request(app.getHttpServer())
        .put(route)
        .set('authorization', unHeaderAuthorization())
        .send({ decision: 'AIME' })
        // Then
        .expect(HttpStatus.OK)
        .expect({ resultat: null })

      expect(
        deciderPropositionOrientationCommandHandler.execute
      ).to.have.been.calledOnceWithExactly(
        {
          idJeune: 'id-jeune',
          idExploration,
          idProposition,
          decision: Exploration.Decision.AIME
        },
        unUtilisateurDecode()
      )
    })

    it("renvoie 400 quand la décision n'existe pas", async () => {
      // When
      await request(app.getHttpServer())
        .put(route)
        .set('authorization', unHeaderAuthorization())
        .send({ decision: 'PEUT_ETRE' })
        // Then
        .expect(HttpStatus.BAD_REQUEST)

      expect(
        deciderPropositionOrientationCommandHandler.execute
      ).not.to.have.been.called()
    })

    it("renvoie 400 quand l'exploration n'est pas un UUID", async () => {
      // When
      await request(app.getHttpServer())
        .put(
          `/jeunes/id-jeune/orientation/explorations/pas-un-uuid/propositions/${idProposition}`
        )
        .set('authorization', unHeaderAuthorization())
        .send({ decision: 'AIME' })
        // Then
        .expect(HttpStatus.BAD_REQUEST)

      expect(
        deciderPropositionOrientationCommandHandler.execute
      ).not.to.have.been.called()
    })

    it("renvoie 400 quand la proposition n'est pas un UUID", async () => {
      // When
      await request(app.getHttpServer())
        .put(
          `/jeunes/id-jeune/orientation/explorations/${idExploration}/propositions/pas-un-uuid`
        )
        .set('authorization', unHeaderAuthorization())
        .send({ decision: 'AIME' })
        // Then
        .expect(HttpStatus.BAD_REQUEST)

      expect(
        deciderPropositionOrientationCommandHandler.execute
      ).not.to.have.been.called()
    })

    it("renvoie 404 quand l'exploration ou la proposition est introuvable", async () => {
      // Given
      deciderPropositionOrientationCommandHandler.execute.resolves(
        failure(new NonTrouveError('Proposition', idProposition))
      )

      // When
      await request(app.getHttpServer())
        .put(route)
        .set('authorization', unHeaderAuthorization())
        .send({ decision: 'PASSE' })
        // Then
        .expect(HttpStatus.NOT_FOUND)
    })

    ensureUserAuthenticationFailsIfInvalid('put', route)
  })

  describe('GET /jeunes/:idJeune/orientation/favoris', () => {
    const route = '/jeunes/id-jeune/orientation/favoris'

    beforeEach(() => {
      getMetiersFavorisOrientationQueryHandler.execute.reset()
      getMetiersFavorisOrientationQueryHandler.execute.resolves({
        metiers: []
      })
    })

    it('renvoie les métiers favoris', async () => {
      // When
      await request(app.getHttpServer())
        .get(route)
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.OK)
        .expect({ metiers: [] })

      expect(
        getMetiersFavorisOrientationQueryHandler.execute
      ).to.have.been.calledOnceWithExactly(
        { idJeune: 'id-jeune' },
        unUtilisateurDecode()
      )
    })

    ensureUserAuthenticationFailsIfInvalid('get', route)
  })

  describe('DELETE /jeunes/:idJeune/orientation/favoris/:codeRome', () => {
    const route = '/jeunes/id-jeune/orientation/favoris/D1102'

    beforeEach(() => {
      retirerMetierFavoriOrientationCommandHandler.execute.reset()
      retirerMetierFavoriOrientationCommandHandler.execute.resolves(
        emptySuccess()
      )
    })

    it('retire le métier des favoris', async () => {
      // When
      await request(app.getHttpServer())
        .delete(route)
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.NO_CONTENT)

      expect(
        retirerMetierFavoriOrientationCommandHandler.execute
      ).to.have.been.calledOnceWithExactly(
        { idJeune: 'id-jeune', codeRome: 'D1102' },
        unUtilisateurDecode()
      )
    })

    ensureUserAuthenticationFailsIfInvalid('delete', route)
  })
})
