import axios from 'axios'
import { DateTime } from 'luxon'
import * as nock from 'nock'
import {
  ErreurHttp,
  NonTrouveError
} from 'src/building-blocks/types/domain-error'
import {
  failure,
  isFailure,
  isSuccess,
  success
} from 'src/building-blocks/types/result'
import { PoleEmploiClient } from 'src/infrastructure/clients/pole-emploi-client'
import { DateService } from 'src/utils/date-service'
import { ExternalApiLoggerService } from 'src/utils/external-api-logger.service'
import { RateLimiterService } from 'src/utils/rate-limiter.service'
import { desNotificationsDunJeunePoleEmploi } from 'test/fixtures/notification.fixture'
import {
  notificationsRDVPEDto,
  uneOffreEmploiDto
} from 'test/fixtures/offre-emploi.fixture'
import { expect, StubbedClass, stubClass } from 'test/utils'
import { testConfig } from 'test/utils/module-for-testing'

describe('PoleEmploiClient', () => {
  let poleEmploiClient: PoleEmploiClient
  const uneDatetimeDeMaintenant = DateTime.fromISO('2020-04-06T12:00:00.000Z')
  const configService = testConfig()
  const rateLimiterService = new RateLimiterService(configService)
  let dateService: StubbedClass<DateService>

  beforeEach(() => {
    dateService = stubClass(DateService)
    dateService.now.returns(uneDatetimeDeMaintenant)

    const externalApiLogger = stubClass(ExternalApiLoggerService)
    externalApiLogger.createAxios.returns(axios.create())

    poleEmploiClient = new PoleEmploiClient(
      configService,
      dateService,
      rateLimiterService,
      externalApiLogger
    )
  })
  describe('getToken', () => {
    it('retourne un nouveau token quand pas de token en mémoire', async () => {
      // Given
      poleEmploiClient.inMemoryToken = {
        token: undefined,
        tokenDate: undefined
      }
      nock('https://entreprise.pole-emploi.fr')
        .post(
          '/connexion/oauth2/access_token',
          'grant_type=client_credentials&client_id=pole-emploi-client-id&client_secret=pole-emploi-client-secret&scope=pole-emploi-scope'
        )
        .query({
          realm: '/partenaire'
        })
        .reply(201, {
          access_token: 'un-premier-token',
          expires_in: 1499
        })
        .isDone()

      // When
      const token = await poleEmploiClient.getToken()

      // Then
      expect(token).to.equal('un-premier-token')
    })

    it('retourne un token quand token en mémoire expiré', async () => {
      // Given
      const uneDatetimeDePlusDe25Minutes = uneDatetimeDeMaintenant.minus({
        minutes: 26
      })

      poleEmploiClient.inMemoryToken = {
        token: 'un-token-de-plus-de-25-min',
        tokenDate: uneDatetimeDePlusDe25Minutes
      }
      poleEmploiClient.tokenExpiryInSeconds = 1499

      nock('https://entreprise.pole-emploi.fr')
        .post(
          '/connexion/oauth2/access_token',
          'grant_type=client_credentials&client_id=pole-emploi-client-id&client_secret=pole-emploi-client-secret&scope=pole-emploi-scope'
        )
        .query({
          realm: '/partenaire'
        })
        .reply(201, {
          access_token: 'un-nouveau-token',
          expires_in: 1499
        })
        .isDone()

      // When
      const token = await poleEmploiClient.getToken()

      // Then
      expect(token).to.equal('un-nouveau-token')
    })

    it('retourne un token en mémoire quand le token en mémoire est valide', async () => {
      // Given
      const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
        minutes: 20
      })

      poleEmploiClient.inMemoryToken = {
        token: 'un-token',
        tokenDate: uneDatetimeDeMoinsDe25Minutes
      }

      // When
      const token = await poleEmploiClient.getToken()

      // Then
      expect(token).to.equal('un-token')
    })
  })
  describe('getWithRetry', () => {
    describe("quand l'appel est OK", () => {
      it('fait un http get avec les bons paramètres et renvoie un succes', async () => {
        // Given
        const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
          minutes: 20
        })
        poleEmploiClient.inMemoryToken = {
          token: 'test-token',
          tokenDate: uneDatetimeDeMoinsDe25Minutes
        }

        nock('https://api.peio.pe-qvr.fr/partenaire')
          .get('/offresdemploi/v2/offres/1')
          .reply(200, {
            resultats: []
          })
          .isDone()

        // When
        const result = await poleEmploiClient.getWithRetry(
          'offresdemploi/v2/offres/1'
        )

        // Then
        expect(result._isSuccess).to.be.true()
        if (isSuccess(result)) {
          expect(result.data.status).to.equal(200)
          expect(result.data.data).to.deep.equal({ resultats: [] })
        }
      })
    })
    describe("quand l'appel est KO", () => {
      it('renvoie une failure pour un retour http entre 400 et 500', async () => {
        // Given
        const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
          minutes: 20
        })
        poleEmploiClient.inMemoryToken = {
          token: 'test-token',
          tokenDate: uneDatetimeDeMoinsDe25Minutes
        }

        nock('https://api.peio.pe-qvr.fr/partenaire')
          .get('/offresdemploi/v2/offres/1')
          .reply(400)
          .isDone()

        // When
        const result = await poleEmploiClient.getWithRetry(
          'offresdemploi/v2/offres/1'
        )

        // Then
        expect(result).to.deep.equal(
          failure(new ErreurHttp('Erreur API POLE EMPLOI', 400))
        )
      })
      it("quand c'est une 429, retry après le temps qu'il faut", async () => {
        // Given
        const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
          minutes: 20
        })
        poleEmploiClient.inMemoryToken = {
          token: 'test-token',
          tokenDate: uneDatetimeDeMoinsDe25Minutes
        }

        nock('https://api.peio.pe-qvr.fr/partenaire')
          .defaultReplyHeaders({ 'retry-after': '1' })
          .get('/offresdemploi/v2/offres/1')
          .reply(429)
          .isDone()
        nock('https://api.peio.pe-qvr.fr/partenaire')
          .get('/offresdemploi/v2/offres/1')
          .reply(200)
          .isDone()

        // When
        const result = await poleEmploiClient.getWithRetry(
          'offresdemploi/v2/offres/1'
        )

        // Then
        expect(result._isSuccess).to.be.true()
        expect(dateService.attendre).to.have.been.calledOnceWithExactly(1000)
      })
      it("quand c'est une 429, rejette quand ce n'est plus le premier retry", async () => {
        // Given
        const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
          minutes: 20
        })
        poleEmploiClient.inMemoryToken = {
          token: 'test-token',
          tokenDate: uneDatetimeDeMoinsDe25Minutes
        }

        nock('https://api.peio.pe-qvr.fr/partenaire')
          .defaultReplyHeaders({ 'retry-after': '1' })
          .get('/offresdemploi/v2/offres/1')
          .reply(429)
          .isDone()
        nock('https://api.peio.pe-qvr.fr/partenaire')
          .defaultReplyHeaders({ 'retry-after': '1' })
          .get('/offresdemploi/v2/offres/1')
          .reply(429)
          .isDone()

        // When
        const result = await poleEmploiClient.getWithRetry(
          'offresdemploi/v2/offres/1'
        )

        // Then
        expect(result).to.deep.equal(
          failure(new ErreurHttp('Erreur API POLE EMPLOI', 429))
        )
      })
      it('throw une erreur pour un retour http supérieur à 500', async () => {
        // Given
        const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
          minutes: 20
        })
        poleEmploiClient.inMemoryToken = {
          token: 'test-token',
          tokenDate: uneDatetimeDeMoinsDe25Minutes
        }

        nock('https://api.peio.pe-qvr.fr/partenaire')
          .get('/offresdemploi/v2/offres/1')
          .reply(500)
          .isDone()

        await expect(
          poleEmploiClient.getWithRetry('offresdemploi/v2/offres/1')
        ).to.be.rejected()
      })
    })
  })
  describe('getOffreEmploi', () => {
    it("récupère l'offre quand elle existe", async () => {
      // Given
      const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
        minutes: 20
      })
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMoinsDe25Minutes
      }

      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/offresdemploi/v2/offres/1')
        .reply(200, uneOffreEmploiDto())
        .isDone()

      // When
      const offreEmploi = await poleEmploiClient.getOffreEmploi('1')

      // Then
      expect(offreEmploi).to.deep.equal(success(uneOffreEmploiDto()))
    })
    it("undefiend quand l'offre n'existe pas", async () => {
      // Given
      const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
        minutes: 20
      })
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMoinsDe25Minutes
      }

      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/offresdemploi/v2/offres/1')
        .reply(400)
        .isDone()

      // When
      const offreEmploi = await poleEmploiClient.getOffreEmploi('1')

      // Then
      expect(offreEmploi).to.deep.equal(success(undefined))
    })
    it("undefiend quand l'offre n'existe pas (204)", async () => {
      // Given
      const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
        minutes: 20
      })
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMoinsDe25Minutes
      }

      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/offresdemploi/v2/offres/1')
        .reply(204)
        .isDone()

      // When
      const offreEmploi = await poleEmploiClient.getOffreEmploi('1')

      // Then
      expect(offreEmploi).to.deep.equal(success(''))
    })
    it('failure quand la récupération est en erreur', async () => {
      // Given
      const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
        minutes: 20
      })
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMoinsDe25Minutes
      }

      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/offresdemploi/v2/offres/1')
        .reply(401)
        .isDone()

      // When
      const offreEmploi = await poleEmploiClient.getOffreEmploi('1')

      // Then
      expect(offreEmploi).to.deep.equal(
        failure(new ErreurHttp('Erreur API POLE EMPLOI', 401))
      )
    })
  })
  describe('getOffresEmploi', () => {
    it('récupère les offres demandées', async () => {
      // Given
      const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
        minutes: 20
      })
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMoinsDe25Minutes
      }

      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/offresdemploi/v2/offres/search?param=value')
        .reply(
          200,
          { resultats: [uneOffreEmploiDto()] },
          { 'content-range': 'offres 0-149/1811' }
        )
        .isDone()

      // When
      const offreEmploi = await poleEmploiClient.getOffresEmploi(
        new URLSearchParams({ param: 'value' })
      )

      // Then
      expect(offreEmploi).to.deep.equal(
        success({
          total: 1811,
          resultats: [uneOffreEmploiDto()]
        })
      )
    })
    it('renvoie un tableau vide quand il y a une 204', async () => {
      // Given
      const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
        minutes: 20
      })
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMoinsDe25Minutes
      }

      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/offresdemploi/v2/offres/search?param=value')
        .reply(204, undefined, { 'content-range': 'offres 0-149/1811' })
        .isDone()

      // When
      const offreEmploi = await poleEmploiClient.getOffresEmploi(
        new URLSearchParams({ param: 'value' })
      )

      // Then
      expect(offreEmploi).to.deep.equal(
        success({
          total: 0,
          resultats: []
        })
      )
    })
  })
  describe('getEvenementsEmploi', () => {
    it('récupère les évènements', async () => {
      // Given
      const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
        minutes: 20
      })
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMoinsDe25Minutes
      }
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .post('/evenements/v1/mee/evenements?page=0&size=10')
        .reply(200, { totalElements: 0, content: [] })
        .isDone()

      // When
      const evenementsEmploi = await poleEmploiClient.getEvenementsEmploi({
        page: 1,
        limit: 10,
        codePostaux: ['75001']
      })

      // Then
      expect(evenementsEmploi).to.deep.equal(
        success({ totalElements: 0, content: [] })
      )
    })
  })
  describe('getEvenementEmploi', () => {
    it("récupère l'évènement", async () => {
      // Given
      const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
        minutes: 20
      })
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMoinsDe25Minutes
      }
      const id = '123'
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get(`/evenements/v1/mee/evenement/${id}`)
        .reply(200, { id: 123 })
        .isDone()

      // When
      const evenementEmploi = await poleEmploiClient.getEvenementEmploi(id)

      // Then
      expect(evenementEmploi).to.deep.equal(success({ id: 123 }))
    })
  })

  describe('getCodesMetiersRome', () => {
    beforeEach(() => {
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMaintenant.minus({ minutes: 20 })
      }
    })

    it('demande uniquement le code et renvoie les codes de la liste', async () => {
      // Given
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/rome-metiers/v1/metiers/metier')
        .query({ champs: 'code' })
        .reply(200, [
          { code: 'M1833', libelle: 'Ingénieur sécurité web' },
          { code: 'A1101', libelle: 'Conducteur d’engins agricoles' }
        ])

      // When
      const result = await poleEmploiClient.getCodesMetiersRome()

      // Then
      expect(result).to.deep.equal(success(['M1833', 'A1101']))
    })

    it("remonte un échec quand l'API refuse la requête", async () => {
      // Given
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/rome-metiers/v1/metiers/metier')
        .query({ champs: 'code' })
        .reply(403)

      // When
      const result = await poleEmploiClient.getCodesMetiersRome()

      // Then
      expect(isFailure(result)).to.equal(true)
    })

    it("lève une erreur quand l'API est en panne", async () => {
      // Given
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/rome-metiers/v1/metiers/metier')
        .query({ champs: 'code' })
        .reply(500)

      // When
      const promise = poleEmploiClient.getCodesMetiersRome()

      // Then
      await expect(promise).to.be.rejectedWith(Error)
    })
  })

  describe('getFicheMetierRome', () => {
    const champsFicheMetier =
      'code,libelle,definition,accesEmploi,riasecMajeur,obsolete,centresInteretsLies(principal,centreInteret(code,libelle)),contextesTravail(categorie,libelle)'
    const ficheA1101 = {
      accesEmploi: 'Cet emploi est accessible sans diplôme particulier. ',
      centresInteretsLies: [
        {
          centreInteret: {
            code: '9',
            libelle: "J'aime être au contact de la nature"
          },
          principal: true
        },
        {
          centreInteret: { code: '13', libelle: "J'aime l'activité physique" },
          principal: false
        }
      ],
      code: 'A1101',
      contextesTravail: [
        { categorie: 'CONDITIONS_TRAVAIL', libelle: 'En extérieur' }
      ],
      definition: 'Réalise des travaux agricoles mécanisés. \\nAménage.',
      libelle: "Conducteur / Conductrice d'engins agricoles",
      obsolete: false,
      riasecMajeur: 'R'
    }

    beforeEach(() => {
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMaintenant.minus({ minutes: 20 })
      }
    })

    it('demande les champs de la fiche et renvoie la fiche', async () => {
      // Given
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/rome-metiers/v1/metiers/metier/A1101')
        .query({ champs: champsFicheMetier })
        .reply(200, ficheA1101)

      // When
      const result = await poleEmploiClient.getFicheMetierRome('A1101')

      // Then
      expect(result).to.deep.equal(success(ficheA1101))
    })

    it("renvoie NonTrouveError quand le code n'existe pas", async () => {
      // Given
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/rome-metiers/v1/metiers/metier/Z9999')
        .query({ champs: champsFicheMetier })
        .reply(404)

      // When
      const result = await poleEmploiClient.getFicheMetierRome('Z9999')

      // Then
      expect(result).to.deep.equal(
        failure(new NonTrouveError('FicheMetierRome', 'Z9999'))
      )
    })

    it('renvoie une ErreurHttp quand ce n’est pas un 404', async () => {
      // Given
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/rome-metiers/v1/metiers/metier/A1101')
        .query({ champs: champsFicheMetier })
        .reply(403)

      // When
      const result = await poleEmploiClient.getFicheMetierRome('A1101')

      // Then
      expect(isFailure(result)).to.equal(true)
      if (isFailure(result)) {
        expect(result.error).to.be.instanceOf(ErreurHttp)
        expect((result.error as ErreurHttp).statusCode).to.equal(403)
      }
    })

    it("lève une erreur quand l'API est en panne", async () => {
      // Given
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/rome-metiers/v1/metiers/metier/A1101')
        .query({ champs: champsFicheMetier })
        .reply(500)

      // When
      const promise = poleEmploiClient.getFicheMetierRome('A1101')

      // Then
      await expect(promise).to.be.rejectedWith(Error)
    })
  })

  describe('getAgencesFT', () => {
    it('retourne les agences renvoyees par le referentiel', async () => {
      // Given
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMaintenant.minus({ minutes: 20 })
      }
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/referentielagences/v1/agences')
        .reply(200, [
          {
            code: 'PDL0092',
            codeSafir: '44155',
            libelle: 'NANTES MALAKOFF',
            libelleEtendu: 'Agence France Travail NANTES MALAKOFF',
            type: 'APE',
            codeRegionINSEE: '52',
            adressePrincipale: { communeImplantation: '44109' }
          }
        ])
        .isDone()

      // When
      const result = await poleEmploiClient.getAgencesFT()

      // Then
      expect(isSuccess(result)).to.equal(true)
      if (isSuccess(result)) {
        expect(result.data.length).to.equal(1)
        expect(result.data[0].codeSafir).to.equal('44155')
        expect(result.data[0].adressePrincipale.communeImplantation).to.equal(
          '44109'
        )
      }
    })

    it('remonte un echec quand le referentiel repond en erreur', async () => {
      // Given
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMaintenant.minus({ minutes: 20 })
      }
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/referentielagences/v1/agences')
        .reply(404)
        .isDone()

      // When
      const result = await poleEmploiClient.getAgencesFT()

      // Then
      expect(isFailure(result)).to.equal(true)
    })
  })

  describe('getAgencesFTParCommune', () => {
    const agenceStMichel = {
      code: 'OCC0075',
      codeSafir: '31037',
      libelle: 'TOULOUSE ST-MICHEL',
      libelleEtendu: 'Agence France Travail TOULOUSE ST-MICHEL',
      type: 'APE',
      contact: { telephonePublic: '39-49' },
      adressePrincipale: {
        ligne4: "2 AVENUE DE L'URSS",
        ligne5: '',
        ligne6: '31400 TOULOUSE',
        communeImplantation: '31555',
        bureauDistributeur: '31400'
      },
      horaires: [
        {
          jour: 1,
          ouvertureMatin: '08:30',
          fermetureMatin: '12:30',
          horaireFerme: 'N',
          ouvertureApresMidiRDV: '12:30',
          fermetureApresMidiRDV: '16:30',
          horaireFermeRDV: 'N'
        }
      ]
    }

    beforeEach(() => {
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMaintenant.minus({ minutes: 20 })
      }
    })

    it('appelle le référentiel avec la commune, la zone de compétence et les horaires', async () => {
      // Given
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/referentielagences/v1/agences')
        .query({ commune: '31555', zonecompetence: 'true', horaire: 'true' })
        .reply(200, [agenceStMichel])

      // When
      const result = await poleEmploiClient.getAgencesFTParCommune('31555')

      // Then
      expect(result).to.deep.equal(success([agenceStMichel]))
    })

    it('renvoie une liste vide quand le référentiel répond 204', async () => {
      // Given
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/referentielagences/v1/agences')
        .query({ commune: '75056', zonecompetence: 'true', horaire: 'true' })
        .reply(204)

      // When
      const result = await poleEmploiClient.getAgencesFTParCommune('75056')

      // Then
      expect(result).to.deep.equal(success([]))
    })

    it('remonte un échec quand le référentiel refuse la requête', async () => {
      // Given
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/referentielagences/v1/agences')
        .query({ commune: '31555', zonecompetence: 'true', horaire: 'true' })
        .reply(403)

      // When
      const result = await poleEmploiClient.getAgencesFTParCommune('31555')

      // Then
      expect(isFailure(result)).to.equal(true)
    })

    it('lève une erreur quand le référentiel est en panne', async () => {
      // Given
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/referentielagences/v1/agences')
        .query({ commune: '31555', zonecompetence: 'true', horaire: 'true' })
        .reply(500)

      // When
      const promise = poleEmploiClient.getAgencesFTParCommune('31555')

      // Then
      await expect(promise).to.be.rejectedWith(Error)
    })
  })

  describe('getMetiersRomeApi', () => {
    it('retourne la liste des métiers avec leurs appellations', async () => {
      // Given
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMaintenant.minus({ minutes: 20 })
      }
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/rome-metiers/v1/metiers/metier')
        .query({ champs: 'appellations(code,libelle),code,libelle' })
        .reply(200, [
          {
            code: 'M1833',
            libelle: 'Ingénieur / Ingénieure sécurité web',
            appellations: [
              { code: '38468', libelle: 'Expert / Experte en cybersécurité' }
            ]
          },
          {
            code: 'M1856',
            libelle: 'Architecte en sécurité des systèmes',
            appellations: []
          }
        ])
        .isDone()

      // When
      const result = await poleEmploiClient.getMetiersRomeApi()

      // Then
      expect(result).to.deep.equal(
        success([
          {
            code: 'M1833',
            libelle: 'Ingénieur / Ingénieure sécurité web',
            appellations: [
              { code: '38468', libelle: 'Expert / Experte en cybersécurité' }
            ]
          },
          {
            code: 'M1856',
            libelle: 'Architecte en sécurité des systèmes',
            appellations: []
          }
        ])
      )
    })

    it("retourne une erreur quand l'API échoue", async () => {
      // Given
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMaintenant.minus({ minutes: 20 })
      }
      nock('https://api.peio.pe-qvr.fr/partenaire')
        .get('/rome-metiers/v1/metiers/metier')
        .query({ champs: 'appellations(code,libelle),code,libelle' })
        .reply(404)
        .isDone()

      // When
      const result = await poleEmploiClient.getMetiersRomeApi()

      // Then
      expect(result).to.deep.equal(
        failure(new ErreurHttp('Erreur API POLE EMPLOI', 404))
      )
    })
  })

  describe('getNotificationsRendezVous', () => {
    it('récupère les notifications', async () => {
      // Given
      const uneDatetimeDeMoinsDe25Minutes = uneDatetimeDeMaintenant.minus({
        minutes: 20
      })
      poleEmploiClient.inMemoryToken = {
        token: 'test-token',
        tokenDate: uneDatetimeDeMoinsDe25Minutes
      }
      const body = {
        listeIdExterneDE: [],
        dateDebutCreation: '2020-10-09',
        dateFinCreation: '2020-10-10'
      }

      nock('https://api.peio.pe-qvr.fr/partenaire')
        .post(
          '/listernotificationspartenaires/v1/notifications/partenaires',
          body
        )
        .reply(200, notificationsRDVPEDto())
        .isDone()

      // When
      const notificationsRendezVous =
        await poleEmploiClient.getNotificationsRendezVous(
          [],
          '2020-10-09',
          '2020-10-10'
        )

      // Then
      expect(notificationsRendezVous).to.deep.equal([
        desNotificationsDunJeunePoleEmploi()
      ])
    })
  })
})
