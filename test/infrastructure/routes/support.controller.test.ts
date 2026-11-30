import { HttpStatus, INestApplication } from '@nestjs/common'
import * as request from 'supertest'
import { DeconnecterJeunesDispositifCommandHandler } from '../../../src/application/commands/support/deconnecter-jeunes-dispositif.command.handler'
import { ArchiverJeuneSupportCommandHandler } from '../../../src/application/commands/support/archiver-jeune-support.command.handler'
import { DesarchiverJeuneCommandHandler } from '../../../src/application/commands/support/desarchiver-jeune.command.handler'
import { DesarchiverJeunesConseillerCommandHandler } from '../../../src/application/commands/support/desarchiver-jeunes-conseiller.command.handler'
import { CreerJeunePESupportCommandHandler } from '../../../src/application/commands/support/creer-jeune-pe-support-command-handler.service'
import { SupprimerArchiveJeuneCommandHandler } from '../../../src/application/commands/support/supprimer-archive-jeune.command.handler'
import {
  CreerSuperviseursCommand,
  CreerSuperviseursCommandHandler
} from '../../../src/application/commands/support/creer-superviseurs.command.handler'
import {
  DeleteSuperviseursCommand,
  DeleteSuperviseursCommandHandler
} from '../../../src/application/commands/support/delete-superviseurs.command.handler'
import { FusionnerAgencesCommandHandler } from '../../../src/application/commands/support/fusionner-agences.command.handler'
import { UpdateAgenceConseillerCommandHandler } from '../../../src/application/commands/support/update-agence-conseiller.command.handler'
import {
  TransfererJeunesConseillerCommand,
  TransfererJeunesConseillerCommandHandler
} from '../../../src/application/commands/transferer-jeunes-conseiller.command.handler'
import { NonTrouveError } from '../../../src/building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  success
} from '../../../src/building-blocks/types/result'
import { Authentification } from '../../../src/domain/authentification'
import { Core } from '../../../src/domain/core'
import { expect, StubbedClass } from '../../utils'
import { getApplicationWithStubbedDependencies } from '../../utils/module-for-testing'
import { OidcClient } from '../../../src/infrastructure/clients/oidc-client.db'
import {
  Planificateur,
  PlanificateurRepositoryToken
} from '../../../src/domain/planificateur'
import { createSandbox, SinonStub } from 'sinon'
import Bull from 'bull'
import { unConseillerDuJeune, unJeune } from '../../fixtures/jeune.fixture'

describe('SupportController', () => {
  let archiverJeuneSupportCommandHandler: StubbedClass<ArchiverJeuneSupportCommandHandler>
  let deconnecterJeunesDispositifCommandHandler: StubbedClass<DeconnecterJeunesDispositifCommandHandler>
  let desarchiverJeuneCommandHandler: StubbedClass<DesarchiverJeuneCommandHandler>
  let desarchiverJeunesConseillerCommandHandler: StubbedClass<DesarchiverJeunesConseillerCommandHandler>
  let creerJeuneSupportCommandHandler: StubbedClass<CreerJeunePESupportCommandHandler>
  let supprimerArchiveJeuneCommandHandler: StubbedClass<SupprimerArchiveJeuneCommandHandler>
  let updateAgenceCommandHandler: StubbedClass<UpdateAgenceConseillerCommandHandler>
  let fusionnerAgencesCommandHandler: StubbedClass<FusionnerAgencesCommandHandler>
  let creerSuperviseursCommandHandler: StubbedClass<CreerSuperviseursCommandHandler>
  let deleteSuperviseursCommandHandler: StubbedClass<DeleteSuperviseursCommandHandler>
  let transfererJeunesConseillerCommandHandler: StubbedClass<TransfererJeunesConseillerCommandHandler>
  let oidcClient: StubbedClass<OidcClient>
  let planificateurRepository: Planificateur.Repository
  let app: INestApplication
  const sandbox = createSandbox()

  before(async () => {
    app = await getApplicationWithStubbedDependencies()
    planificateurRepository = app.get(PlanificateurRepositoryToken)
    sandbox.stub(planificateurRepository, 'compterLesJobs')
    sandbox.stub(planificateurRepository, 'listerJobs')
    archiverJeuneSupportCommandHandler = app.get(
      ArchiverJeuneSupportCommandHandler
    )
    desarchiverJeuneCommandHandler = app.get(DesarchiverJeuneCommandHandler)
    desarchiverJeunesConseillerCommandHandler = app.get(
      DesarchiverJeunesConseillerCommandHandler
    )
    creerJeuneSupportCommandHandler = app.get(CreerJeunePESupportCommandHandler)
    supprimerArchiveJeuneCommandHandler = app.get(
      SupprimerArchiveJeuneCommandHandler
    )
    updateAgenceCommandHandler = app.get(UpdateAgenceConseillerCommandHandler)
    fusionnerAgencesCommandHandler = app.get(FusionnerAgencesCommandHandler)
    creerSuperviseursCommandHandler = app.get(CreerSuperviseursCommandHandler)
    deleteSuperviseursCommandHandler = app.get(DeleteSuperviseursCommandHandler)
    transfererJeunesConseillerCommandHandler = app.get(
      TransfererJeunesConseillerCommandHandler
    )
    deconnecterJeunesDispositifCommandHandler = app.get(
      DeconnecterJeunesDispositifCommandHandler
    )
    oidcClient = app.get(OidcClient)
  })

  after(() => {
    sandbox.restore()
  })

  describe('POST /support/jeunes/logout', () => {
    it('planifie la déconnexion des jeunes du dispositif', async () => {
      // Given
      deconnecterJeunesDispositifCommandHandler.execute.resolves(emptySuccess())

      // When
      await request(app.getHttpServer())
        .post('/support/jeunes/logout')
        .set({ 'X-API-KEY': 'api-key-support' })
        .send({ dispositif: 'AIJ' })
        // Then
        .expect(HttpStatus.NO_CONTENT)

      expect(
        deconnecterJeunesDispositifCommandHandler.execute
      ).to.have.been.calledOnceWithExactly(
        { dispositif: 'AIJ' },
        Authentification.unUtilisateurSupport()
      )
    })

    it('refuse un dispositif inconnu', async () => {
      // Given
      deconnecterJeunesDispositifCommandHandler.execute.resetHistory()

      // When
      await request(app.getHttpServer())
        .post('/support/jeunes/logout')
        .set({ 'X-API-KEY': 'api-key-support' })
        .send({ dispositif: 'INCONNU' })
        // Then
        .expect(HttpStatus.BAD_REQUEST)

      expect(
        deconnecterJeunesDispositifCommandHandler.execute
      ).not.to.have.been.called()
    })
  })

  describe('POST /support/jeunes/logout/:idJeune', () => {
    it('retourne une 200', async () => {
      // When
      await request(app.getHttpServer())
        .post('/support/jeunes/logout/test')
        .set({ 'X-API-KEY': 'api-key-support' })
        // Then
        .expect(HttpStatus.CREATED)

      expect(oidcClient.deleteAccount).to.have.been.calledOnceWithExactly(
        'test'
      )
    })
  })

  describe('POST /support/jeunes', () => {
    it('crée un jeune pour le conseiller cible via le support', async () => {
      // Given
      const idConseiller = 'id-conseiller'
      const jeune = unJeune({
        id: 'id-jeune',
        firstName: 'Prenom',
        lastName: 'Nom',
        conseiller: unConseillerDuJeune({ id: idConseiller })
      })
      creerJeuneSupportCommandHandler.execute.resolves(success(jeune))

      // When
      await request(app.getHttpServer())
        .post('/support/jeunes')
        .set({ 'X-API-KEY': 'api-key-support' })
        .send({
          idConseiller,
          firstName: 'Prenom',
          lastName: 'Nom',
          email: 'JEUNE@example.com',
          motif: 'Conseiller absent'
        })
        // Then
        .expect(HttpStatus.CREATED)
        .expect({
          id: jeune.id,
          firstName: jeune.firstName,
          lastName: jeune.lastName,
          idConseiller
        })

      expect(
        creerJeuneSupportCommandHandler.execute
      ).to.have.been.calledOnceWithExactly(
        {
          idConseiller,
          firstName: 'Prenom',
          lastName: 'Nom',
          email: 'JEUNE@example.com',
          motif: 'Conseiller absent'
        },
        Authentification.unUtilisateurSupport()
      )
    })

    it('retourne une erreur quand la commande échoue', async () => {
      // Given
      creerJeuneSupportCommandHandler.execute.resolves(
        failure(new NonTrouveError('Conseiller', 'id-conseiller'))
      )

      // When
      await request(app.getHttpServer())
        .post('/support/jeunes')
        .set({ 'X-API-KEY': 'api-key-support' })
        .send({
          idConseiller: 'id-conseiller',
          firstName: 'Prenom',
          lastName: 'Nom',
          email: 'jeune@example.com'
        })
        // Then
        .expect(HttpStatus.NOT_FOUND)
    })

    it("n'autorise pas la route sans API key support", async () => {
      // When
      await request(app.getHttpServer())
        .post('/support/jeunes')
        .send({
          idConseiller: 'id-conseiller',
          firstName: 'Prenom',
          lastName: 'Nom',
          email: 'jeune@example.com'
        })
        // Then
        .expect(HttpStatus.UNAUTHORIZED)
    })
  })

  describe('POST /support/archiver-jeune/:idJeune', () => {
    describe('quand la commande est en succes', () => {
      it('archive le jeune', async () => {
        // Given
        const idJeune = 'test'
        archiverJeuneSupportCommandHandler.execute.resolves(emptySuccess())

        // When
        await request(app.getHttpServer())
          .post('/support/archiver-jeune/test')
          .set({ 'X-API-KEY': 'api-key-support' })
          // Then
          .expect(HttpStatus.NO_CONTENT)

        expect(
          archiverJeuneSupportCommandHandler.execute
        ).to.have.been.calledOnceWithExactly(
          { idJeune },
          Authentification.unUtilisateurSupport()
        )
      })
    })
    describe('quand la commande est en echec', () => {
      it('throw une erreur', async () => {
        // Given
        const idJeune = 'test'
        archiverJeuneSupportCommandHandler.execute.resolves(
          failure(new NonTrouveError('Jeune', idJeune))
        )

        // When
        await request(app.getHttpServer())
          .post('/support/archiver-jeune/test')
          .set({ 'X-API-KEY': 'api-key-support' })
          // Then
          .expect(HttpStatus.NOT_FOUND)

        expect(
          archiverJeuneSupportCommandHandler.execute
        ).to.have.been.calledOnceWithExactly(
          { idJeune },
          Authentification.unUtilisateurSupport()
        )
      })
    })
    describe('auth', () => {
      it('fail avec mauvaise api key', async () => {
        // Given
        const idJeune = 'test'
        archiverJeuneSupportCommandHandler.execute.resolves(
          failure(new NonTrouveError('Jeune', idJeune))
        )

        // When
        await request(app.getHttpServer())
          .post('/support/archiver-jeune/test')
          .set({ 'X-API-KEY': 'api-key-inconnue' })
          // Then
          .expect(HttpStatus.UNAUTHORIZED)
      })
    })
  })

  describe('POST /support/desarchiver-jeune/:idArchive', () => {
    describe('quand la commande est en succes', () => {
      it('désarchive le jeune et retourne le résumé', async () => {
        // Given
        const resume = {
          idJeune: 'id-jeune',
          fusionAvecCompteRecree: false,
          rattacheAuConseiller: false,
          emailRestaure: true,
          actionsRestaurees: 2,
          rendezVousRestaures: 1,
          actionsIgnoreesDoublon: 0,
          rendezVousIgnoresDoublon: 0,
          animationsCollectivesNonRestaurees: 0,
          favorisRestaures: 3,
          recherchesRestaurees: 1,
          messagesRestaures: 5
        }
        desarchiverJeuneCommandHandler.execute.resolves(success(resume))

        // When
        await request(app.getHttpServer())
          .post('/support/desarchiver-jeune/42')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({ idJeuneRecree: 'id-recree' })
          // Then
          .expect(HttpStatus.CREATED)
          .expect(resume)

        expect(
          desarchiverJeuneCommandHandler.execute
        ).to.have.been.calledOnceWithExactly(
          {
            idArchive: 42,
            idConseiller: undefined,
            idJeuneRecree: 'id-recree'
          },
          Authentification.unUtilisateurSupport()
        )
      })
    })
    describe('quand la commande est en echec', () => {
      it('throw une erreur', async () => {
        // Given
        desarchiverJeuneCommandHandler.execute.resolves(
          failure(new NonTrouveError('ArchiveJeune', '42'))
        )

        // When
        await request(app.getHttpServer())
          .post('/support/desarchiver-jeune/42')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({ idConseiller: 'id-conseiller' })
          // Then
          .expect(HttpStatus.NOT_FOUND)
      })
    })
    describe('validation', () => {
      it('rejette un idConseiller vide', async () => {
        // When
        await request(app.getHttpServer())
          .post('/support/desarchiver-jeune/42')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({ idConseiller: '' })
          // Then
          .expect(HttpStatus.BAD_REQUEST)
      })
      it('rejette un idJeuneRecree vide', async () => {
        // When
        await request(app.getHttpServer())
          .post('/support/desarchiver-jeune/42')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({ idJeuneRecree: '' })
          // Then
          .expect(HttpStatus.BAD_REQUEST)
      })
      it('rejette un idArchive non numérique', async () => {
        // When
        await request(app.getHttpServer())
          .post('/support/desarchiver-jeune/abc')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({ idConseiller: 'id-conseiller' })
          // Then
          .expect(HttpStatus.BAD_REQUEST)
      })
    })
    describe('auth', () => {
      it('fail avec mauvaise api key', async () => {
        // When
        await request(app.getHttpServer())
          .post('/support/desarchiver-jeune/42')
          .set({ 'X-API-KEY': 'api-key-inconnue' })
          .send({ idConseiller: 'id-conseiller' })
          // Then
          .expect(HttpStatus.UNAUTHORIZED)
      })
    })
  })

  describe('POST /support/desarchiver-jeunes-conseiller', () => {
    describe('quand la commande est en succes', () => {
      it("planifie le désarchivage et retourne l'idConseiller", async () => {
        // Given
        desarchiverJeunesConseillerCommandHandler.execute.resolves(
          success({ idConseiller: 'conseiller-id' })
        )

        // When
        await request(app.getHttpServer())
          .post('/support/desarchiver-jeunes-conseiller')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({
            emailConseiller: 'conseiller@example.com',
            idPopulation: 'id-population'
          })
          // Then
          .expect(HttpStatus.CREATED)
          .expect({ idConseiller: 'conseiller-id' })

        expect(
          desarchiverJeunesConseillerCommandHandler.execute
        ).to.have.been.calledOnceWithExactly(
          {
            emailConseiller: 'conseiller@example.com',
            idPopulation: 'id-population'
          },
          Authentification.unUtilisateurSupport()
        )
      })
    })
    describe('quand la commande est en echec', () => {
      it('throw une erreur', async () => {
        // Given
        desarchiverJeunesConseillerCommandHandler.execute.resolves(
          failure(
            new NonTrouveError("Conseiller avec l'email", 'inconnu@example.com')
          )
        )

        // When
        await request(app.getHttpServer())
          .post('/support/desarchiver-jeunes-conseiller')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({
            emailConseiller: 'inconnu@example.com',
            idPopulation: 'id-population'
          })
          // Then
          .expect(HttpStatus.NOT_FOUND)
      })
    })
    describe('validation', () => {
      it('rejette un emailConseiller vide', async () => {
        // When
        await request(app.getHttpServer())
          .post('/support/desarchiver-jeunes-conseiller')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({ emailConseiller: '', idPopulation: 'id-population' })
          // Then
          .expect(HttpStatus.BAD_REQUEST)
      })
      it('rejette un body sans emailConseiller', async () => {
        // When
        await request(app.getHttpServer())
          .post('/support/desarchiver-jeunes-conseiller')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({ idPopulation: 'id-population' })
          // Then
          .expect(HttpStatus.BAD_REQUEST)
      })
      it('rejette un body sans idPopulation', async () => {
        // When
        await request(app.getHttpServer())
          .post('/support/desarchiver-jeunes-conseiller')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({ emailConseiller: 'conseiller@example.com' })
          // Then
          .expect(HttpStatus.BAD_REQUEST)
      })
    })
    describe('auth', () => {
      it('fail avec mauvaise api key', async () => {
        // When
        await request(app.getHttpServer())
          .post('/support/desarchiver-jeunes-conseiller')
          .set({ 'X-API-KEY': 'api-key-inconnue' })
          .send({
            emailConseiller: 'conseiller@example.com',
            idPopulation: 'id-population'
          })
          // Then
          .expect(HttpStatus.UNAUTHORIZED)
      })
    })
  })

  describe('POST /support/changer-agence-conseiller-milo', () => {
    const idConseiller = 'test'
    const idNouvelleAgence = 'b'
    describe('quand la commande est en succes', () => {
      it("change l'agence du conseiller", async () => {
        // Given
        updateAgenceCommandHandler.execute.resolves(
          success({
            idAncienneAgence: 'a',
            idNouvelleAgence: 'b',
            infosTransfertAnimationsCollectives: []
          })
        )

        // When
        await request(app.getHttpServer())
          .post('/support/changer-agence-conseiller-milo')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({ idConseiller, idNouvelleAgence })
          // Then
          .expect(HttpStatus.CREATED)

        expect(
          updateAgenceCommandHandler.execute
        ).to.have.been.calledOnceWithExactly(
          { idConseiller, idNouvelleAgence },
          Authentification.unUtilisateurSupport()
        )
      })
    })
    describe('quand la commande est en echec', () => {
      it('throw une erreur', async () => {
        // Given
        updateAgenceCommandHandler.execute.resolves(
          failure(new NonTrouveError('Agence', 'b'))
        )

        // When
        await request(app.getHttpServer())
          .post('/support/changer-agence-conseiller-milo')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({ idConseiller, idNouvelleAgence })
          // Then
          .expect(HttpStatus.NOT_FOUND)

        expect(
          updateAgenceCommandHandler.execute
        ).to.have.been.calledOnceWithExactly(
          { idConseiller, idNouvelleAgence },
          Authentification.unUtilisateurSupport()
        )
      })
    })
    describe('auth', () => {
      it('fail sans api key', async () => {
        // Given
        updateAgenceCommandHandler.execute.resolves(
          failure(new NonTrouveError('Agence', 'b'))
        )

        // When
        await request(app.getHttpServer())
          .post('/support/changer-agence-conseiller-milo')
          .set({ 'X-API-KEY': 'api-key' })
          .send({ idConseiller, idNouvelleAgence })
          // Then
          .expect(HttpStatus.UNAUTHORIZED)
      })
    })
  })

  describe('POST /support/fusionner-agences', () => {
    const idAgenceSource = 'test'
    const idAgenceCible = 'b'
    describe('quand la commande est en succes', () => {
      it("change l'agence", async () => {
        // Given
        fusionnerAgencesCommandHandler.execute.resolves(
          success([
            {
              emailConseiller: 'test',
              idAncienneAgence: 'a',
              idNouvelleAgence: 'b',
              infosTransfertAnimationsCollectives: []
            }
          ])
        )

        // When
        await request(app.getHttpServer())
          .post('/support/fusionner-agences')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({ idAgenceSource, idAgenceCible })
          // Then
          .expect(HttpStatus.CREATED)

        expect(
          fusionnerAgencesCommandHandler.execute
        ).to.have.been.calledOnceWithExactly(
          { idAgenceSource, idAgenceCible },
          Authentification.unUtilisateurSupport()
        )
      })
    })
    describe('quand la commande est en echec', () => {
      it('throw une erreur', async () => {
        // Given
        fusionnerAgencesCommandHandler.execute.resolves(
          failure(new NonTrouveError('Agence', 'b'))
        )

        // When
        await request(app.getHttpServer())
          .post('/support/fusionner-agences')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send({ idAgenceSource, idAgenceCible })
          // Then
          .expect(HttpStatus.NOT_FOUND)

        expect(
          fusionnerAgencesCommandHandler.execute
        ).to.have.been.calledOnceWithExactly(
          { idAgenceSource, idAgenceCible },
          Authentification.unUtilisateurSupport()
        )
      })
    })
    describe('auth', () => {
      it('fail sans api key', async () => {
        // Given
        fusionnerAgencesCommandHandler.execute.resolves(
          failure(new NonTrouveError('Agence', 'b'))
        )

        // When
        await request(app.getHttpServer())
          .post('/support/fusionner-agences')
          .set({ 'X-API-KEY': 'api-key' })
          .send({ idAgenceSource, idAgenceCible })
          // Then
          .expect(HttpStatus.UNAUTHORIZED)
      })
    })
  })

  describe('POST /support/transferer-jeunes', () => {
    describe('quand tous les paramètres sont renseignés', () => {
      it('retourne un succès', async () => {
        // Given
        const payload = {
          idConseillerSource: 'id-conseiller-source',
          idConseillerCible: 'id-conseiller-cible',
          idsJeunes: ['1']
        }

        const command: TransfererJeunesConseillerCommand = {
          ...payload,
          estTemporaire: false,
          provenanceUtilisateur: Authentification.Type.SUPPORT
        }
        transfererJeunesConseillerCommandHandler.execute
          .withArgs(command)
          .resolves(emptySuccess())

        // When
        await request(app.getHttpServer())
          .post('/support/transferer-jeunes')
          .set({ 'X-API-KEY': 'api-key-support' })
          .send(payload)
          // Then
          .expect(HttpStatus.NO_CONTENT)

        expect(
          transfererJeunesConseillerCommandHandler.execute
        ).to.have.been.calledOnceWithExactly(
          command,
          Authentification.unUtilisateurSupport()
        )
      })
    })
  })

  describe('POST /support/superviseurs', () => {
    describe('quand le payload est valide', () => {
      it('renvoie 201', async () => {
        // Given
        const command: CreerSuperviseursCommand = {
          emails: ['test@octo.com']
        }

        creerSuperviseursCommandHandler.execute
          .withArgs(command)
          .resolves(emptySuccess())

        // When - Then
        await request(app.getHttpServer())
          .post('/support/superviseurs')
          .send(command)
          .set({ 'X-API-KEY': 'api-key-support' })
          .expect(HttpStatus.CREATED)
      })
    })
    describe("quand le payload n'est pas valide", () => {
      it('renvoie 400 quand le champ email est pas bon', async () => {
        // Given
        const payload = {
          superviseurs: [{ email: 'test', structure: Core.Structure.MILO }]
        }

        // When - Then
        await request(app.getHttpServer())
          .post('/support/superviseurs')
          .send(payload)
          .set({ 'X-API-KEY': 'api-key-support' })
          .expect(HttpStatus.BAD_REQUEST)
      })
      it('renvoie 400 quand le superviseur est incomplet', async () => {
        // Given
        const payload = {
          superviseurs: [{ email: 'test@octo.com' }]
        }

        // When - Then
        await request(app.getHttpServer())
          .post('/support/superviseurs')
          .send(payload)
          .set({ 'X-API-KEY': 'api-key-support' })
          .expect(HttpStatus.BAD_REQUEST)
      })
    })
  })

  describe('DELETE /support/superviseurs', () => {
    describe('quand le payload est valide', () => {
      it('renvoie 201', async () => {
        // Given
        const command: DeleteSuperviseursCommand = {
          emails: ['test@octo.com']
        }

        deleteSuperviseursCommandHandler.execute
          .withArgs(command)
          .resolves(emptySuccess())

        // When - Then
        await request(app.getHttpServer())
          .delete('/support/superviseurs')
          .send(command)
          .set({ 'X-API-KEY': 'api-key-support' })
          .expect(HttpStatus.NO_CONTENT)
      })
    })
    describe("quand le payload n'est pas valide", () => {
      it('renvoie 400 quand le champ email est pas bon', async () => {
        // Given
        const payload = {
          superviseurs: [{ email: 'test', structure: Core.Structure.MILO }]
        }

        // When - Then
        await request(app.getHttpServer())
          .delete('/support/superviseurs')
          .send(payload)
          .set({ 'X-API-KEY': 'api-key-support' })
          .expect(HttpStatus.BAD_REQUEST)
      })
      it('renvoie 400 quand le superviseur est incomplet', async () => {
        // Given
        const payload = {
          superviseurs: [{ email: 'test@octo.com' }]
        }

        // When - Then
        await request(app.getHttpServer())
          .delete('/support/superviseurs')
          .send(payload)
          .set({ 'X-API-KEY': 'api-key-support' })
          .expect(HttpStatus.BAD_REQUEST)
      })
    })
  })

  describe('DELETE /support/archives-jeune/:idArchive', () => {
    describe('quand la commande est en succès', () => {
      it('retourne un 200', async () => {
        // Given
        supprimerArchiveJeuneCommandHandler.execute.resolves(emptySuccess())

        // When
        await request(app.getHttpServer())
          .delete('/support/archives-jeune/42')
          .set({ 'X-API-KEY': 'api-key-support' })
          // Then
          .expect(HttpStatus.OK)

        expect(
          supprimerArchiveJeuneCommandHandler.execute
        ).to.have.been.calledOnceWithExactly(
          { idArchive: 42 },
          Authentification.unUtilisateurSupport()
        )
      })
    })

    describe("quand l'archive n'est pas trouvée", () => {
      it('retourne une 404', async () => {
        // Given
        supprimerArchiveJeuneCommandHandler.execute.resolves(
          failure(new NonTrouveError('ArchiveJeune', '42'))
        )

        // When
        await request(app.getHttpServer())
          .delete('/support/archives-jeune/42')
          .set({ 'X-API-KEY': 'api-key-support' })
          // Then
          .expect(HttpStatus.NOT_FOUND)
      })
    })

    describe('auth', () => {
      it('fail avec mauvaise api key', async () => {
        // When
        await request(app.getHttpServer())
          .delete('/support/archives-jeune/42')
          .set({ 'X-API-KEY': 'api-key-inconnue' })
          // Then
          .expect(HttpStatus.UNAUTHORIZED)
      })
    })
  })

  describe('GET /support/jobs/stats', () => {
    const stats: Planificateur.StatsJobs = {
      parStatut: {
        waiting: 1,
        active: 2,
        delayed: 3,
        completed: 4,
        failed: 5,
        paused: 0
      },
      parTypeStatutsVivants: [
        {
          type: Planificateur.JobType.ENVOYER_COMMUNICATIONS,
          waiting: 1,
          active: 0,
          delayed: 3,
          failed: 5,
          total: 9
        }
      ]
    }

    it('retourne les stats des jobs', async () => {
      // Given
      ;(planificateurRepository.compterLesJobs as SinonStub).resolves(stats)

      // When - Then
      await request(app.getHttpServer())
        .get('/support/jobs/stats')
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.OK)
        .expect(stats)
    })

    describe('auth', () => {
      it('fail avec mauvaise api key', async () => {
        // When - Then
        await request(app.getHttpServer())
          .get('/support/jobs/stats')
          .set({ 'X-API-KEY': 'api-key-inconnue' })
          .expect(HttpStatus.UNAUTHORIZED)
      })
    })
  })

  describe('GET /support/jobs', () => {
    const job = {
      id: '42',
      data: { type: Planificateur.JobType.ENVOYER_COMMUNICATIONS },
      timestamp: 1000,
      processedOn: 2000,
      finishedOn: 3000,
      attemptsMade: 1,
      failedReason: 'boom'
    } as unknown as Bull.Job

    it('retourne la liste légère des jobs du statut demandé', async () => {
      // Given
      ;(planificateurRepository.listerJobs as SinonStub).resolves([job])

      // When - Then
      await request(app.getHttpServer())
        .get('/support/jobs?statut=failed')
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.OK)
        .expect([
          {
            id: '42',
            type: Planificateur.JobType.ENVOYER_COMMUNICATIONS,
            statut: 'failed',
            timestamp: 1000,
            processedOn: 2000,
            finishedOn: 3000,
            attemptsMade: 1,
            failedReason: 'boom'
          }
        ])

      expect(
        planificateurRepository.listerJobs as SinonStub
      ).to.have.been.calledOnceWithExactly({
        statut: 'failed',
        jobType: undefined,
        debut: undefined,
        fin: undefined
      })
    })

    it('renvoie 400 quand le statut est absent', async () => {
      // When - Then
      await request(app.getHttpServer())
        .get('/support/jobs')
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })

    it('renvoie 400 quand le statut est invalide', async () => {
      // When - Then
      await request(app.getHttpServer())
        .get('/support/jobs?statut=nimporte-quoi')
        .set({ 'X-API-KEY': 'api-key-support' })
        .expect(HttpStatus.BAD_REQUEST)
    })

    describe('auth', () => {
      it('fail avec mauvaise api key', async () => {
        // When - Then
        await request(app.getHttpServer())
          .get('/support/jobs?statut=failed')
          .set({ 'X-API-KEY': 'api-key-inconnue' })
          .expect(HttpStatus.UNAUTHORIZED)
      })
    })
  })
})
