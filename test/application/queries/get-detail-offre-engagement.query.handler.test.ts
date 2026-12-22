import { SinonSandbox } from 'sinon'
import { DetailOffreEngagementQueryModel } from 'src/application/queries/query-models/service-civique.query-model'
import { GetDetailOffreEngagementQueryHandler } from '../../../src/application/queries/get-detail-offre-engagement.query.handler'
import { NonTrouveError } from '../../../src/building-blocks/types/domain-error'
import { failure, success } from '../../../src/building-blocks/types/result'
import { Evenement, EvenementService } from '../../../src/domain/evenement'
import { Offre } from '../../../src/domain/offre/offre'
import { EngagementClient } from '../../../src/infrastructure/clients/engagement-client'
import {
  unUtilisateurConseiller,
  unUtilisateurJeune
} from '../../fixtures/authentification.fixture'
import { uneOffreServiceCiviqueDto } from '../../fixtures/offre-service-civique.fixture'
import { unDetailOffreEngagementQueryModel } from '../../fixtures/query-models/offre-service-civique.query-model.fixtures'
import { createSandbox, expect, StubbedClass, stubClass } from '../../utils'

describe('GetDetailOffreEngagementQueryHandler', () => {
  let getDetailServiceCiviqueQueryHandler: GetDetailOffreEngagementQueryHandler
  let serviceCiviqueClient: StubbedClass<EngagementClient>
  let evenementService: StubbedClass<EvenementService>
  let sandbox: SinonSandbox

  beforeEach(() => {
    sandbox = createSandbox()
    serviceCiviqueClient = stubClass(EngagementClient)
    evenementService = stubClass(EvenementService)

    getDetailServiceCiviqueQueryHandler =
      new GetDetailOffreEngagementQueryHandler(
        serviceCiviqueClient,
        evenementService
      )
  })

  afterEach(() => {
    sandbox.restore()
  })

  describe('handle', () => {
    it('quand l"offre existe', async () => {
      // Given
      const idOffreEngagement = 'unId'
      serviceCiviqueClient.get.resolves({
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as never,
        data: {
          ok: true,
          data: {
            ...uneOffreServiceCiviqueDto(),
            type: 'benevolat',
            remote: 'possible',
            schedule: '2 heures par semaine',
            activity: 'Mentorat parrainage',
            places: 3,
            requirements: ['Être patient'],
            audience: ['children'],
            openToMinors: 'no',
            reducedMobilityAccessible: 'yes',
            compensationAmount: 60,
            compensationAmountMax: 130,
            compensationUnit: 'day',
            compensationType: 'gross'
          }
        }
      })

      // When
      const result = await getDetailServiceCiviqueQueryHandler.handle({
        idOffre: idOffreEngagement
      })

      // Then
      expect(serviceCiviqueClient.get).to.have.been.calledWithExactly(
        'v0/mission/unId'
      )
      const offreEngagement: DetailOffreEngagementQueryModel = {
        id: 'unId',
        typeMission: Offre.Engagement.TypeMission.BENEVOLAT,
        titre: 'unTitre',
        dateDeDebut: '2022-02-17T10:00:00.000Z',
        dateDeFin: '2022-07-17T10:00:00.000Z',
        domaine: 'Informatique',
        ville: 'paris',
        organisation: 'orga de ouf',
        lienAnnonce: 'lienoffre.com',
        urlOrganisation: 'lienorganisation.com',
        adresseMission: 'adresse mission',
        adresseOrganisation: 'adresse organistation',
        codeDepartement: '75',
        description: 'offre très intéressante',
        codePostal: '75018',
        descriptionOrganisation: 'description',
        aDistance: true,
        rythme: '2 heures par semaine',
        activite: 'Mentorat parrainage',
        nombrePlaces: 3,
        prerequis: ['Être patient'],
        publicsAides: ['children'],
        ouvertAuxMineurs: false,
        accessiblePMR: true,
        indemnisation: {
          montant: 60,
          montantMax: 130,
          unite: 'day',
          type: 'gross'
        }
      }
      expect(result).to.be.deep.equal(success(offreEngagement))
    })

    it("n'invente pas les informations absentes", async () => {
      // Given
      serviceCiviqueClient.get.resolves({
        status: 200,
        statusText: 'OK',
        headers: {},
        config: {} as never,
        data: {
          ok: true,
          data: {
            ...uneOffreServiceCiviqueDto(),
            openToMinors: null,
            compensationAmount: null
          }
        }
      })

      // When
      const result = await getDetailServiceCiviqueQueryHandler.handle({
        idOffre: 'unId'
      })

      // Then
      expect(result._isSuccess && result.data).to.deep.include({
        aDistance: false,
        prerequis: [],
        publicsAides: [],
        ouvertAuxMineurs: undefined,
        indemnisation: undefined
      })
    })

    it('quand l"offre n"existe pas', async () => {
      // Given
      const idOffreEngagement = 'unFauxId'
      serviceCiviqueClient.get.rejects({
        response: {
          status: 404,
          data: {
            message: 'Not Found'
          }
        }
      })

      // When
      const result = await getDetailServiceCiviqueQueryHandler.handle({
        idOffre: idOffreEngagement
      })

      // Then
      expect(serviceCiviqueClient.get).to.have.been.calledWithExactly(
        'v0/mission/unFauxId'
      )
      expect(result).to.be.deep.equal(
        failure(new NonTrouveError('OffreEngagement', 'unFauxId'))
      )
    })
  })

  describe('monitor', () => {
    it('enregistre l‘évènement pour un conseiller', async () => {
      // Given
      const utilisateur = unUtilisateurConseiller()
      // When
      await getDetailServiceCiviqueQueryHandler.monitor(
        utilisateur,
        { idOffre: 'unId' },
        success(unDetailOffreEngagementQueryModel())
      )
      // Then
      expect(evenementService.creer).to.have.been.calledWithExactly(
        Evenement.Code.OFFRE_SERVICE_CIVIQUE_AFFICHE,
        utilisateur
      )
    })
    it('enregistre un évènement d‘engagement pour une mission de bénévolat', async () => {
      // Given
      const utilisateur = unUtilisateurConseiller()
      // When
      await getDetailServiceCiviqueQueryHandler.monitor(
        utilisateur,
        { idOffre: 'unId' },
        success(
          unDetailOffreEngagementQueryModel(
            Offre.Engagement.TypeMission.BENEVOLAT
          )
        )
      )
      // Then
      expect(evenementService.creer).to.have.been.calledWithExactly(
        Evenement.Code.OFFRE_ENGAGEMENT_AFFICHEE,
        utilisateur
      )
    })
    it('n‘enregistre pas l‘évènement pour un jeune', async () => {
      // Given
      const utilisateur = unUtilisateurJeune()
      // When
      await getDetailServiceCiviqueQueryHandler.monitor(utilisateur, {
        idOffre: 'unId'
      })
      // Then
      expect(evenementService.creer).to.not.have.been.called()
    })
  })
})
