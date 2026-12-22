import { Evenement, EvenementService } from 'src/domain/evenement'
import {
  GetOffresEngagementQuery,
  GetOffresEngagementQueryHandler
} from '../../../src/application/queries/get-offres-engagement.query.handler'
import { FindAllOffresServicesCiviqueQueryGetter } from '../../../src/application/queries/query-getters/find-all-offres-services-civique.query.getter'
import { success } from '../../../src/building-blocks/types/result'
import { Offre } from '../../../src/domain/offre/offre'
import { unUtilisateurJeune } from '../../fixtures/authentification.fixture'
import { uneOffreEngagementQueryModel } from '../../fixtures/query-models/offre-service-civique.query-model.fixtures'
import { expect, StubbedClass, stubClass } from '../../utils'

describe('GetOffresEngagementQueryHandler', () => {
  let findAllOffresServicesCiviqueQueryGetter: StubbedClass<FindAllOffresServicesCiviqueQueryGetter>
  let getOffresEngagementQueryHandler: GetOffresEngagementQueryHandler
  let evenementService: StubbedClass<EvenementService>

  beforeEach(() => {
    findAllOffresServicesCiviqueQueryGetter = stubClass(
      FindAllOffresServicesCiviqueQueryGetter
    )
    evenementService = stubClass(EvenementService)

    getOffresEngagementQueryHandler = new GetOffresEngagementQueryHandler(
      findAllOffresServicesCiviqueQueryGetter,
      evenementService
    )
  })

  describe('handle', () => {
    it("retourne les missions et le total renvoyé par l'API Engagement", async () => {
      // Given
      const query: GetOffresEngagementQuery = {
        typeMission: Offre.Engagement.TypeMission.BENEVOLAT,
        page: 2,
        limit: 52,
        lat: 48.86899229710103,
        lon: 2.3342718577284205,
        distance: 10,
        dateDeDebutMaximum: '2022-02-17T10:00:00Z',
        dateDeDebutMinimum: '2022-02-17T10:00:00Z',
        domaine: 'environnement'
      }
      const missions = [
        uneOffreEngagementQueryModel(Offre.Engagement.TypeMission.BENEVOLAT)
      ]
      findAllOffresServicesCiviqueQueryGetter.handle
        .withArgs(query)
        .resolves(success({ total: 312, results: missions }))

      // When
      const result = await getOffresEngagementQueryHandler.handle(query)

      // Then
      expect(result).to.deep.equal(
        success({ pagination: { total: 312 }, results: missions })
      )
    })
  })

  describe('monitor', () => {
    it('crée un événement de recherche de service civique', async () => {
      // When
      await getOffresEngagementQueryHandler.monitor(unUtilisateurJeune(), {
        typeMission: Offre.Engagement.TypeMission.SERVICE_CIVIQUE
      })

      // Then
      expect(evenementService.creer).to.have.been.calledWith(
        Evenement.Code.OFFRE_SERVICE_CIVIQUE_RECHERCHEE,
        unUtilisateurJeune()
      )
    })

    it("crée un événement de recherche d'engagement pour les autres missions", async () => {
      // When
      await getOffresEngagementQueryHandler.monitor(unUtilisateurJeune(), {
        typeMission: Offre.Engagement.TypeMission.VOLONTARIAT_SAPEURS_POMPIERS
      })

      // Then
      expect(evenementService.creer).to.have.been.calledWith(
        Evenement.Code.OFFRE_ENGAGEMENT_RECHERCHEE,
        unUtilisateurJeune()
      )
    })

    it("crée un événement de recherche d'engagement pour plusieurs types de volontariat", async () => {
      // When
      await getOffresEngagementQueryHandler.monitor(unUtilisateurJeune(), {
        typeMission: [
          Offre.Engagement.TypeMission.VOLONTARIAT_SAPEURS_POMPIERS,
          Offre.Engagement.TypeMission.VOLONTARIAT_RESERVE_OPERATIONNELLE
        ]
      })

      // Then
      expect(evenementService.creer).to.have.been.calledWith(
        Evenement.Code.OFFRE_ENGAGEMENT_RECHERCHEE,
        unUtilisateurJeune()
      )
    })

    it('crée un événement de recherche de service civique quand le seul type est service civique', async () => {
      // When
      await getOffresEngagementQueryHandler.monitor(unUtilisateurJeune(), {
        typeMission: [Offre.Engagement.TypeMission.SERVICE_CIVIQUE]
      })

      // Then
      expect(evenementService.creer).to.have.been.calledWith(
        Evenement.Code.OFFRE_SERVICE_CIVIQUE_RECHERCHEE,
        unUtilisateurJeune()
      )
    })
  })
})
