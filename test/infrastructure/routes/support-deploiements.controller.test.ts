import { HttpStatus, INestApplication } from '@nestjs/common'
import { DateTime } from 'luxon'
import * as request from 'supertest'
import { AjouterConseillersPopulationCommandHandler } from '../../../src/application/commands/support/ajouter-conseillers-population.command.handler.db'
import { AjouterAgencesFTPopulationCommandHandler } from '../../../src/application/commands/support/ajouter-agences-ft-population.command.handler.db'
import { AjouterStructuresMiloPopulationCommandHandler } from '../../../src/application/commands/support/ajouter-structures-milo-population.command.handler.db'
import { SupprimerAgencesFTPopulationCommandHandler } from '../../../src/application/commands/support/supprimer-agences-ft-population.command.handler.db'
import { SupprimerStructuresMiloPopulationCommandHandler } from '../../../src/application/commands/support/supprimer-structures-milo-population.command.handler.db'
import { AjouterProfilPopulationCommandHandler } from '../../../src/application/commands/support/ajouter-profil-population.command.handler.db'
import { CreerDeploiementCommandHandler } from '../../../src/application/commands/support/creer-deploiement.command.handler.db'
import { CreerFonctionnaliteCommandHandler } from '../../../src/application/commands/support/creer-fonctionnalite.command.handler.db'
import { CreerPopulationCommandHandler } from '../../../src/application/commands/support/creer-population.command.handler.db'
import { SupprimerConseillersPopulationCommandHandler } from '../../../src/application/commands/support/supprimer-conseillers-population.command.handler.db'
import { ModifierDateDeploiementCommandHandler } from '../../../src/application/commands/support/modifier-date-deploiement.command.handler.db'
import { SupprimerDeploiementCommandHandler } from '../../../src/application/commands/support/supprimer-deploiement.command.handler.db'
import { SupprimerFonctionnaliteCommandHandler } from '../../../src/application/commands/support/supprimer-fonctionnalite.command.handler.db'
import { SupprimerPopulationCommandHandler } from '../../../src/application/commands/support/supprimer-population.command.handler.db'
import { SupprimerProfilPopulationCommandHandler } from '../../../src/application/commands/support/supprimer-profil-population.command.handler.db'
import { AnnulerEnvoiCommunicationCommandHandler } from '../../../src/application/commands/support/annuler-envoi-communication.command.handler.db'
import { CreerCommunicationCommandHandler } from '../../../src/application/commands/support/creer-communication.command.handler.db'
import { ModifierCommunicationCommandHandler } from '../../../src/application/commands/support/modifier-communication.command.handler.db'
import { SupprimerCommunicationCommandHandler } from '../../../src/application/commands/support/supprimer-communication.command.handler.db'
import { GetFonctionnalitesSupportQueryHandler } from '../../../src/application/queries/get-fonctionnalites-support.query.handler.db'
import { GetPopulationSupportQueryHandler } from '../../../src/application/queries/get-population-support.query.handler.db'
import { GetPopulationsSupportQueryHandler } from '../../../src/application/queries/get-populations-support.query.handler.db'
import { PopulationSupportQueryModel } from '../../../src/application/queries/query-models/population-support.query-model'
import {
  emptySuccess,
  success
} from '../../../src/building-blocks/types/result'
import { Authentification } from '../../../src/domain/authentification'
import { Communication } from '../../../src/domain/communication'
import { Notification } from '../../../src/domain/notification/notification'
import { Deploiement } from '../../../src/domain/deploiement'
import { Profil } from '../../../src/domain/profil'
import { expect, StubbedClass } from '../../utils'
import { getApplicationWithStubbedDependencies } from '../../utils/module-for-testing'

describe('SupportDeploiementsController', () => {
  let getFonctionnalitesSupportQueryHandler: StubbedClass<GetFonctionnalitesSupportQueryHandler>
  let creerFonctionnaliteCommandHandler: StubbedClass<CreerFonctionnaliteCommandHandler>
  let supprimerFonctionnaliteCommandHandler: StubbedClass<SupprimerFonctionnaliteCommandHandler>
  let getPopulationsSupportQueryHandler: StubbedClass<GetPopulationsSupportQueryHandler>
  let getPopulationSupportQueryHandler: StubbedClass<GetPopulationSupportQueryHandler>
  let creerPopulationCommandHandler: StubbedClass<CreerPopulationCommandHandler>
  let supprimerPopulationCommandHandler: StubbedClass<SupprimerPopulationCommandHandler>
  let ajouterConseillersPopulationCommandHandler: StubbedClass<AjouterConseillersPopulationCommandHandler>
  let supprimerConseillersPopulationCommandHandler: StubbedClass<SupprimerConseillersPopulationCommandHandler>
  let ajouterProfilPopulationCommandHandler: StubbedClass<AjouterProfilPopulationCommandHandler>
  let supprimerProfilPopulationCommandHandler: StubbedClass<SupprimerProfilPopulationCommandHandler>
  let ajouterStructuresMiloPopulationCommandHandler: StubbedClass<AjouterStructuresMiloPopulationCommandHandler>
  let supprimerStructuresMiloPopulationCommandHandler: StubbedClass<SupprimerStructuresMiloPopulationCommandHandler>
  let ajouterAgencesFTPopulationCommandHandler: StubbedClass<AjouterAgencesFTPopulationCommandHandler>
  let supprimerAgencesFTPopulationCommandHandler: StubbedClass<SupprimerAgencesFTPopulationCommandHandler>
  let creerDeploiementCommandHandler: StubbedClass<CreerDeploiementCommandHandler>
  let modifierDateDeploiementCommandHandler: StubbedClass<ModifierDateDeploiementCommandHandler>
  let supprimerDeploiementCommandHandler: StubbedClass<SupprimerDeploiementCommandHandler>
  let creerCommunicationCommandHandler: StubbedClass<CreerCommunicationCommandHandler>
  let modifierCommunicationCommandHandler: StubbedClass<ModifierCommunicationCommandHandler>
  let supprimerCommunicationCommandHandler: StubbedClass<SupprimerCommunicationCommandHandler>
  let annulerEnvoiCommunicationCommandHandler: StubbedClass<AnnulerEnvoiCommunicationCommandHandler>
  let app: INestApplication

  before(async () => {
    app = await getApplicationWithStubbedDependencies()
    getFonctionnalitesSupportQueryHandler = app.get(
      GetFonctionnalitesSupportQueryHandler
    )
    creerFonctionnaliteCommandHandler = app.get(
      CreerFonctionnaliteCommandHandler
    )
    supprimerFonctionnaliteCommandHandler = app.get(
      SupprimerFonctionnaliteCommandHandler
    )
    getPopulationsSupportQueryHandler = app.get(
      GetPopulationsSupportQueryHandler
    )
    getPopulationSupportQueryHandler = app.get(GetPopulationSupportQueryHandler)
    creerPopulationCommandHandler = app.get(CreerPopulationCommandHandler)
    supprimerPopulationCommandHandler = app.get(
      SupprimerPopulationCommandHandler
    )
    ajouterConseillersPopulationCommandHandler = app.get(
      AjouterConseillersPopulationCommandHandler
    )
    supprimerConseillersPopulationCommandHandler = app.get(
      SupprimerConseillersPopulationCommandHandler
    )
    ajouterProfilPopulationCommandHandler = app.get(
      AjouterProfilPopulationCommandHandler
    )
    supprimerProfilPopulationCommandHandler = app.get(
      SupprimerProfilPopulationCommandHandler
    )
    ajouterStructuresMiloPopulationCommandHandler = app.get(
      AjouterStructuresMiloPopulationCommandHandler
    )
    supprimerStructuresMiloPopulationCommandHandler = app.get(
      SupprimerStructuresMiloPopulationCommandHandler
    )
    ajouterAgencesFTPopulationCommandHandler = app.get(
      AjouterAgencesFTPopulationCommandHandler
    )
    supprimerAgencesFTPopulationCommandHandler = app.get(
      SupprimerAgencesFTPopulationCommandHandler
    )
    creerDeploiementCommandHandler = app.get(CreerDeploiementCommandHandler)
    modifierDateDeploiementCommandHandler = app.get(
      ModifierDateDeploiementCommandHandler
    )
    supprimerDeploiementCommandHandler = app.get(
      SupprimerDeploiementCommandHandler
    )
    creerCommunicationCommandHandler = app.get(CreerCommunicationCommandHandler)
    modifierCommunicationCommandHandler = app.get(
      ModifierCommunicationCommandHandler
    )
    supprimerCommunicationCommandHandler = app.get(
      SupprimerCommunicationCommandHandler
    )
    annulerEnvoiCommunicationCommandHandler = app.get(
      AnnulerEnvoiCommunicationCommandHandler
    )
  })

  describe('GET /support/fonctionnalites', () => {
    it('renvoie les ids du référentiel', async () => {
      // Given
      getFonctionnalitesSupportQueryHandler.execute.resolves(
        success({ fonctionnalites: ['DEMARCHES_IA', 'PLAN_ACTION'] })
      )

      // When - Then
      await request(app.getHttpServer())
        .get('/support/fonctionnalites')
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.OK)
        .expect({ fonctionnalites: ['DEMARCHES_IA', 'PLAN_ACTION'] })
    })
  })

  describe('GET /support/populations', () => {
    it('renvoie toutes les populations', async () => {
      // Given
      const populations: PopulationSupportQueryModel[] = [
        {
          id: 'PILOTE_1J1S',
          description: 'Beta testeurs 1J1S',
          conseillers: ['conseiller@email.com'],
          profils: [],
          structuresMilo: ['80620S00'],
          agencesFT: [],
          deploiements: [
            {
              id: 1,
              nature: Deploiement.Nature.FONCTIONNALITE,
              idFonctionnalite: 'PLAN_ACTION',
              dateActivation: '2026-10-13T00:00:00.000Z'
            }
          ],
          communications: []
        }
      ]
      getPopulationsSupportQueryHandler.execute.resolves(success(populations))

      // When - Then
      await request(app.getHttpServer())
        .get('/support/populations')
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.OK)
        .expect(populations)
    })
  })

  describe('POST /support/fonctionnalites', () => {
    it('renvoie 204 quand le payload est valide', async () => {
      // Given
      creerFonctionnaliteCommandHandler.execute.resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .post('/support/fonctionnalites')
        .send({ id: 'PLAN_ACTION' })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)
    })

    it("renvoie 400 quand l'id est absent", async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/fonctionnalites')
        .send({})
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })
  })

  describe('DELETE /support/fonctionnalites/:idFonctionnalite', () => {
    it('renvoie 204 quand la fonctionnalité existe', async () => {
      // Given
      supprimerFonctionnaliteCommandHandler.execute
        .withArgs(
          { id: 'PLAN_ACTION' },
          Authentification.unUtilisateurSupport()
        )
        .resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .delete('/support/fonctionnalites/PLAN_ACTION')
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)
    })
  })

  describe('POST /support/populations', () => {
    it('renvoie 204 quand le payload est valide', async () => {
      // Given
      creerPopulationCommandHandler.execute.resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations')
        .send({ id: 'PILOTE_1J1S', description: 'Beta testeurs 1J1S' })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        creerPopulationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        { id: 'PILOTE_1J1S', description: 'Beta testeurs 1J1S' },
        Authentification.unUtilisateurSupport()
      )
    })

    it("renvoie 400 quand l'id est absent", async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations')
        .send({ description: 'sans id' })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })
  })

  describe('GET /support/populations/:idPopulation', () => {
    it('renvoie la population', async () => {
      // Given
      const queryModel: PopulationSupportQueryModel = {
        id: 'PILOTE_1J1S',
        description: 'Beta testeurs 1J1S',
        conseillers: ['conseiller@email.com'],
        profils: [],
        structuresMilo: [],
        agencesFT: [],
        deploiements: [],
        communications: []
      }
      getPopulationSupportQueryHandler.execute
        .withArgs(
          { idPopulation: 'PILOTE_1J1S' },
          Authentification.unUtilisateurSupport()
        )
        .resolves(success(queryModel))

      // When - Then
      await request(app.getHttpServer())
        .get('/support/populations/PILOTE_1J1S')
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.OK)
        .expect(queryModel)
    })
  })

  describe('DELETE /support/populations/:idPopulation', () => {
    it('renvoie 204 quand la population existe', async () => {
      // Given
      supprimerPopulationCommandHandler.execute
        .withArgs(
          { id: 'PILOTE_1J1S' },
          Authentification.unUtilisateurSupport()
        )
        .resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .delete('/support/populations/PILOTE_1J1S')
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)
    })
  })

  describe('POST /support/populations/conseillers', () => {
    it('renvoie 204 quand le payload est valide', async () => {
      // Given
      ajouterConseillersPopulationCommandHandler.execute.resolves(
        emptySuccess()
      )

      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/conseillers')
        .send({
          idPopulation: 'PILOTE_1J1S',
          emailConseillers: ['conseiller@email.com']
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        ajouterConseillersPopulationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idPopulation: 'PILOTE_1J1S',
          emailConseillers: ['conseiller@email.com']
        },
        Authentification.unUtilisateurSupport()
      )
    })

    it("renvoie 400 quand un email n'en est pas un", async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/conseillers')
        .send({ idPopulation: 'PILOTE_1J1S', emailConseillers: ['test'] })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('renvoie 400 quand la liste est vide', async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/conseillers')
        .send({ idPopulation: 'PILOTE_1J1S', emailConseillers: [] })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })
  })

  describe('DELETE /support/populations/conseillers', () => {
    it('renvoie 204 avec une liste emails', async () => {
      // Given
      supprimerConseillersPopulationCommandHandler.execute.resolves(
        emptySuccess()
      )

      // When - Then
      await request(app.getHttpServer())
        .delete('/support/populations/conseillers')
        .send({
          idPopulation: 'PILOTE_1J1S',
          emailConseillers: ['conseiller@email.com']
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        supprimerConseillersPopulationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idPopulation: 'PILOTE_1J1S',
          emailConseillers: ['conseiller@email.com'],
          supprimerTous: undefined
        },
        Authentification.unUtilisateurSupport()
      )
    })

    it('renvoie 204 avec supprimerTous', async () => {
      // Given
      supprimerConseillersPopulationCommandHandler.execute.resolves(
        emptySuccess()
      )

      // When - Then
      await request(app.getHttpServer())
        .delete('/support/populations/conseillers')
        .send({ idPopulation: 'PILOTE_1J1S', supprimerTous: true })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)
    })

    it('renvoie 400 quand supprimerTous est autre que booléen', async () => {
      // When - Then
      await request(app.getHttpServer())
        .delete('/support/populations/conseillers')
        .send({ idPopulation: 'PILOTE_1J1S', supprimerTous: 'true' })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('renvoie 400 sans emailConseillers ni supprimerTous', async () => {
      // When - Then
      await request(app.getHttpServer())
        .delete('/support/populations/conseillers')
        .send({ idPopulation: 'PILOTE_1J1S' })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('renvoie 400 avec une liste vide sans supprimerTous', async () => {
      // When - Then
      await request(app.getHttpServer())
        .delete('/support/populations/conseillers')
        .send({
          idPopulation: 'PILOTE_1J1S',
          emailConseillers: [],
          supprimerTous: false
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })
  })

  describe('POST /support/populations/profils', () => {
    it('renvoie 204 avec structure et dispositif', async () => {
      // Given
      ajouterProfilPopulationCommandHandler.execute.resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/profils')
        .send({
          idPopulation: 'FT_CEJ',
          structure: Profil.Structure.FRANCE_TRAVAIL,
          dispositif: Profil.Dispositif.CEJ
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        ajouterProfilPopulationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idPopulation: 'FT_CEJ',
          structure: Profil.Structure.FRANCE_TRAVAIL,
          dispositif: Profil.Dispositif.CEJ
        },
        Authentification.unUtilisateurSupport()
      )
    })

    it('renvoie 204 sans dispositif', async () => {
      // Given
      ajouterProfilPopulationCommandHandler.execute.resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/profils')
        .send({ idPopulation: 'MILO_TOUS', structure: Profil.Structure.MILO })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)
    })

    it('renvoie 400 quand la structure est inconnue', async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/profils')
        .send({ idPopulation: 'MILO_TOUS', structure: 'PAS_BON' })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })
  })

  describe('DELETE /support/populations/profils', () => {
    it('renvoie 204 quand le payload est valide', async () => {
      // Given
      supprimerProfilPopulationCommandHandler.execute.resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .delete('/support/populations/profils')
        .send({ idPopulation: 'MILO_TOUS', structure: Profil.Structure.MILO })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        supprimerProfilPopulationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idPopulation: 'MILO_TOUS',
          structure: Profil.Structure.MILO,
          dispositif: undefined
        },
        Authentification.unUtilisateurSupport()
      )
    })
  })

  describe('POST /support/populations/structures-milo', () => {
    it('renvoie 204 quand le payload est valide', async () => {
      // Given
      ajouterStructuresMiloPopulationCommandHandler.execute.resolves(
        emptySuccess()
      )

      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/structures-milo')
        .send({
          idPopulation: 'PILOTE_1J1S',
          idStructuresMilo: ['80620S00', '75056S00']
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        ajouterStructuresMiloPopulationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idPopulation: 'PILOTE_1J1S',
          idStructuresMilo: ['80620S00', '75056S00']
        },
        Authentification.unUtilisateurSupport()
      )
    })

    it('renvoie 400 sans idStructuresMilo', async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/structures-milo')
        .send({ idPopulation: 'PILOTE_1J1S' })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('renvoie 400 avec une liste vide', async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/structures-milo')
        .send({ idPopulation: 'PILOTE_1J1S', idStructuresMilo: [] })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('renvoie 400 avec plus de 100 éléments', async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/structures-milo')
        .send({
          idPopulation: 'PILOTE_1J1S',
          idStructuresMilo: Array.from({ length: 101 }, (_, i) => `ID${i}`)
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })
  })

  describe('DELETE /support/populations/structures-milo', () => {
    it('renvoie 204 quand le payload est valide', async () => {
      // Given
      supprimerStructuresMiloPopulationCommandHandler.execute.resolves(
        emptySuccess()
      )

      // When - Then
      await request(app.getHttpServer())
        .delete('/support/populations/structures-milo')
        .send({ idPopulation: 'PILOTE_1J1S', idStructuresMilo: ['80620S00'] })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        supprimerStructuresMiloPopulationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        { idPopulation: 'PILOTE_1J1S', idStructuresMilo: ['80620S00'] },
        Authentification.unUtilisateurSupport()
      )
    })
  })

  describe('POST /support/populations/agences-ft', () => {
    it('renvoie 204 quand le payload est valide', async () => {
      // Given
      ajouterAgencesFTPopulationCommandHandler.execute.resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/agences-ft')
        .send({ idPopulation: 'PILOTE_1J1S', idAgences: ['75056', '13055'] })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        ajouterAgencesFTPopulationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idPopulation: 'PILOTE_1J1S',
          idAgences: ['75056', '13055'],
          dispositifs: undefined
        },
        Authentification.unUtilisateurSupport()
      )
    })

    it('transmet les dispositifs quand ils restreignent les agences', async () => {
      // Given
      ajouterAgencesFTPopulationCommandHandler.execute.resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/agences-ft')
        .send({
          idPopulation: 'PILOTE_1J1S',
          idAgences: ['75056'],
          dispositifs: [Profil.Dispositif.CEJ, Profil.Dispositif.AIJ]
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        ajouterAgencesFTPopulationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idPopulation: 'PILOTE_1J1S',
          idAgences: ['75056'],
          dispositifs: [Profil.Dispositif.CEJ, Profil.Dispositif.AIJ]
        },
        Authentification.unUtilisateurSupport()
      )
    })

    it('renvoie 400 avec un dispositif en double dans la liste', async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/agences-ft')
        .send({
          idPopulation: 'PILOTE_1J1S',
          idAgences: ['75056'],
          dispositifs: [Profil.Dispositif.CEJ, Profil.Dispositif.CEJ]
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('renvoie 400 sans idAgences', async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/agences-ft')
        .send({ idPopulation: 'PILOTE_1J1S' })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('renvoie 400 avec une liste vide', async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/agences-ft')
        .send({ idPopulation: 'PILOTE_1J1S', idAgences: [] })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('renvoie 400 avec plus de 100 éléments', async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/populations/agences-ft')
        .send({
          idPopulation: 'PILOTE_1J1S',
          idAgences: Array.from({ length: 101 }, (_, i) => `ID${i}`)
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })
  })

  describe('DELETE /support/populations/agences-ft', () => {
    it('renvoie 204 quand le payload est valide', async () => {
      // Given
      supprimerAgencesFTPopulationCommandHandler.execute.resolves(
        emptySuccess()
      )

      // When - Then
      await request(app.getHttpServer())
        .delete('/support/populations/agences-ft')
        .send({ idPopulation: 'PILOTE_1J1S', idAgences: ['75056'] })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        supprimerAgencesFTPopulationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        { idPopulation: 'PILOTE_1J1S', idAgences: ['75056'] },
        Authentification.unUtilisateurSupport()
      )
    })
  })

  describe('POST /support/deploiements', () => {
    it("renvoie 201 et l'id pour une fonctionnalité", async () => {
      // Given
      creerDeploiementCommandHandler.execute.resolves(success({ id: 7 }))

      // When - Then
      await request(app.getHttpServer())
        .post('/support/deploiements')
        .send({
          nature: Deploiement.Nature.FONCTIONNALITE,
          idPopulation: 'PILOTE_1J1S',
          idFonctionnalite: 'PLAN_ACTION',
          dateActivation: '2026-10-13T00:00:00.000Z'
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.CREATED)
        .expect({ id: 7 })

      expect(
        creerDeploiementCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          nature: Deploiement.Nature.FONCTIONNALITE,
          idPopulation: 'PILOTE_1J1S',
          idFonctionnalite: 'PLAN_ACTION',
          dateActivation: DateTime.fromISO('2026-10-13T00:00:00.000Z')
        },
        Authentification.unUtilisateurSupport()
      )
    })

    it('renvoie 201 pour une migration sans fonctionnalité', async () => {
      // Given
      creerDeploiementCommandHandler.execute.resolves(success({ id: 8 }))

      // When - Then
      await request(app.getHttpServer())
        .post('/support/deploiements')
        .send({
          nature: Deploiement.Nature.MIGRATION,
          idPopulation: 'PHASE_A_MIGRATION',
          dateActivation: '2026-10-01T00:00:00.000Z'
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.CREATED)
        .expect({ id: 8 })
    })

    it('renvoie 400 quand la nature est inconnue', async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/deploiements')
        .send({
          nature: 'AUTRE',
          idPopulation: 'PILOTE_1J1S',
          dateActivation: '2026-10-13T00:00:00.000Z'
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })

    it("renvoie 400 quand la date d'activation n'est pas une date", async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/deploiements')
        .send({
          nature: Deploiement.Nature.MIGRATION,
          idPopulation: 'PILOTE_1J1S',
          dateActivation: 'demain'
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })
  })

  describe('PUT /support/deploiements/:idDeploiement', () => {
    it('renvoie 204 et transmet la nouvelle date', async () => {
      // Given
      modifierDateDeploiementCommandHandler.execute.resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .put('/support/deploiements/7')
        .send({ dateActivation: '2026-11-02T00:00:00.000Z' })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        modifierDateDeploiementCommandHandler.execute
      ).to.have.been.calledWithExactly(
        { id: 7, dateActivation: DateTime.fromISO('2026-11-02T00:00:00.000Z') },
        Authentification.unUtilisateurSupport()
      )
    })

    it("renvoie 400 quand la date n'est pas une date", async () => {
      // When - Then
      await request(app.getHttpServer())
        .put('/support/deploiements/7')
        .send({ dateActivation: 'demain' })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })
  })

  describe('DELETE /support/deploiements/:idDeploiement', () => {
    it('renvoie 204 quand le déploiement existe', async () => {
      // Given
      supprimerDeploiementCommandHandler.execute
        .withArgs({ id: 7 }, Authentification.unUtilisateurSupport())
        .resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .delete('/support/deploiements/7')
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)
    })

    it("renvoie 400 quand l'id n'est pas un entier", async () => {
      // When - Then
      await request(app.getHttpServer())
        .delete('/support/deploiements/sept')
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })
  })

  describe('POST /support/communications', () => {
    const payload = {
      idPopulation: 'PHASE_C',
      destinataire: 'CONSEILLER',
      type: 'IN_APP',
      dateDebut: '2026-09-30T00:00:00.000Z',
      dateFin: '2026-10-15T00:00:00.000Z',
      titre: 'Votre application évolue',
      contenu: 'Le 15 octobre 2026…'
    }

    it("renvoie 201 et l'id", async () => {
      // Given
      creerCommunicationCommandHandler.execute.resolves(success({ id: 3 }))

      // When - Then
      await request(app.getHttpServer())
        .post('/support/communications')
        .send(payload)
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.CREATED)
        .expect({ id: 3 })

      expect(
        creerCommunicationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idPopulation: 'PHASE_C',
          destinataire: Communication.Destinataire.CONSEILLER,
          type: Communication.Type.IN_APP,
          dateDebut: DateTime.fromISO('2026-09-30T00:00:00.000Z'),
          dateFin: DateTime.fromISO('2026-10-15T00:00:00.000Z'),
          titre: 'Votre application évolue',
          contenu: 'Le 15 octobre 2026…',
          ctaLabel: undefined,
          ctaUrl: undefined,
          ctaUrlAndroid: undefined,
          ctaUrlIos: undefined,
          typeNotification: undefined,
          push: undefined
        },
        Authentification.unUtilisateurSupport()
      )
    })

    it("transmet le libellé et le lien du bouton d'une communication CONSEILLER", async () => {
      // Given
      creerCommunicationCommandHandler.execute.resolves(success({ id: 3 }))

      // When - Then
      await request(app.getHttpServer())
        .post('/support/communications')
        .send({
          ...payload,
          ctaLabel: 'Donner mon avis',
          ctaUrl: 'https://tally.so/r/exemple'
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.CREATED)

      expect(
        creerCommunicationCommandHandler.execute
      ).to.have.been.calledWithMatch({
        destinataire: Communication.Destinataire.CONSEILLER,
        ctaLabel: 'Donner mon avis',
        ctaUrl: 'https://tally.so/r/exemple'
      })
    })

    it('renvoie 400 quand le destinataire est inconnu', async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/communications')
        .send({ ...payload, destinataire: 'TOUT_LE_MONDE' })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('renvoie 400 quand le libellé du bouton dépasse 255 caractères', async () => {
      // When - Then
      await request(app.getHttpServer())
        .post('/support/communications')
        .send({
          ...payload,
          ctaLabel: 'a'.repeat(256),
          ctaUrl: 'https://tally.so/r/exemple'
        })
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)

      expect(creerCommunicationCommandHandler.execute).not.to.have.been.called()
    })

    for (const champ of ['ctaUrlAndroid', 'ctaUrlIos']) {
      it(`renvoie 400 quand ${champ} dépasse 255 caractères`, async () => {
        // When - Then
        await request(app.getHttpServer())
          .post('/support/communications')
          .send({
            ...payload,
            destinataire: Communication.Destinataire.JEUNE,
            ctaLabel: 'Télécharger Parcours Emploi',
            ctaUrlAndroid: 'https://play.google.com/store/apps/details?id=x',
            ctaUrlIos: 'https://apps.apple.com/app/id1',
            [champ]: 'https://exemple.fr/' + 'a'.repeat(250)
          })
          .set({ 'X-API-KEY': 'api-key-support' })
          .expect(HttpStatus.BAD_REQUEST)

        expect(
          creerCommunicationCommandHandler.execute
        ).not.to.have.been.called()
      })
    }

    it('crée une communication IN_APP sans date de fin', async () => {
      // Given
      creerCommunicationCommandHandler.execute.resolves(success({ id: 3 }))
      const { dateFin: _dateFin, ...payloadSansDateFin } = payload

      // When - Then
      await request(app.getHttpServer())
        .post('/support/communications')
        .send(payloadSansDateFin)
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.CREATED)

      expect(
        creerCommunicationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idPopulation: 'PHASE_C',
          destinataire: Communication.Destinataire.CONSEILLER,
          type: Communication.Type.IN_APP,
          dateDebut: DateTime.fromISO('2026-09-30T00:00:00.000Z'),
          dateFin: undefined,
          titre: 'Votre application évolue',
          contenu: 'Le 15 octobre 2026…',
          ctaLabel: undefined,
          ctaUrl: undefined,
          ctaUrlAndroid: undefined,
          ctaUrlIos: undefined,
          typeNotification: undefined,
          push: undefined
        },
        Authentification.unUtilisateurSupport()
      )
    })

    it('transmet typeNotification et push pour une communication NOTIFICATION, sans date de fin', async () => {
      // Given
      creerCommunicationCommandHandler.execute.resolves(success({ id: 3 }))
      const { dateFin: _dateFin, ...payloadNotification } = {
        ...payload,
        destinataire: 'JEUNE',
        type: 'NOTIFICATION',
        titre: 'Courte',
        contenu: 'Court',
        typeNotification: 'MIGRATION_PARCOURS_EMPLOI',
        push: true
      }

      // When - Then
      await request(app.getHttpServer())
        .post('/support/communications')
        .send(payloadNotification)
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.CREATED)

      expect(
        creerCommunicationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          idPopulation: 'PHASE_C',
          destinataire: Communication.Destinataire.JEUNE,
          type: Communication.Type.NOTIFICATION,
          dateDebut: DateTime.fromISO('2026-09-30T00:00:00.000Z'),
          dateFin: undefined,
          titre: 'Courte',
          contenu: 'Court',
          ctaLabel: undefined,
          ctaUrl: undefined,
          ctaUrlAndroid: undefined,
          ctaUrlIos: undefined,
          typeNotification: Notification.Type.MIGRATION_PARCOURS_EMPLOI,
          push: true
        },
        Authentification.unUtilisateurSupport()
      )
    })
  })

  describe('PUT /support/communications/:idCommunication', () => {
    const payload = {
      idPopulation: 'PHASE_C',
      destinataire: 'CONSEILLER',
      type: 'IN_APP',
      dateDebut: '2026-09-30T00:00:00.000Z',
      dateFin: '2026-10-15T00:00:00.000Z',
      titre: 'Titre corrigé',
      contenu: 'Contenu corrigé'
    }

    it('renvoie 204', async () => {
      // Given
      modifierCommunicationCommandHandler.execute.resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .put('/support/communications/3')
        .send(payload)
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        modifierCommunicationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          id: 3,
          idPopulation: 'PHASE_C',
          destinataire: Communication.Destinataire.CONSEILLER,
          type: Communication.Type.IN_APP,
          dateDebut: DateTime.fromISO('2026-09-30T00:00:00.000Z'),
          dateFin: DateTime.fromISO('2026-10-15T00:00:00.000Z'),
          titre: 'Titre corrigé',
          contenu: 'Contenu corrigé',
          ctaLabel: undefined,
          ctaUrl: undefined,
          ctaUrlAndroid: undefined,
          ctaUrlIos: undefined,
          typeNotification: undefined,
          push: undefined
        },
        Authentification.unUtilisateurSupport()
      )
    })

    it('modifie une communication en retirant sa date de fin', async () => {
      // Given
      modifierCommunicationCommandHandler.execute.resolves(emptySuccess())
      const { dateFin: _dateFin, ...payloadSansDateFin } = payload

      // When - Then
      await request(app.getHttpServer())
        .put('/support/communications/3')
        .send(payloadSansDateFin)
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        modifierCommunicationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        {
          id: 3,
          idPopulation: 'PHASE_C',
          destinataire: Communication.Destinataire.CONSEILLER,
          type: Communication.Type.IN_APP,
          dateDebut: DateTime.fromISO('2026-09-30T00:00:00.000Z'),
          dateFin: undefined,
          titre: 'Titre corrigé',
          contenu: 'Contenu corrigé',
          ctaLabel: undefined,
          ctaUrl: undefined,
          ctaUrlAndroid: undefined,
          ctaUrlIos: undefined,
          typeNotification: undefined,
          push: undefined
        },
        Authentification.unUtilisateurSupport()
      )
    })
  })

  describe('DELETE /support/communications/:idCommunication', () => {
    it('renvoie 204', async () => {
      // Given
      supprimerCommunicationCommandHandler.execute.resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .delete('/support/communications/3')
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        supprimerCommunicationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        { id: 3 },
        Authentification.unUtilisateurSupport()
      )
    })
  })

  describe('POST /support/communications/:idCommunication/envoi/annulation', () => {
    it('renvoie 204', async () => {
      // Given
      annulerEnvoiCommunicationCommandHandler.execute.resolves(emptySuccess())

      // When - Then
      await request(app.getHttpServer())
        .post('/support/communications/3/envoi/annulation')
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.NO_CONTENT)

      expect(
        annulerEnvoiCommunicationCommandHandler.execute
      ).to.have.been.calledWithExactly(
        { id: 3 },
        Authentification.unUtilisateurSupport()
      )
    })
  })
})
