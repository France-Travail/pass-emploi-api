import { GetOffresEngagementQuery } from '../../../../src/application/queries/get-offres-engagement.query.handler'
import { FindAllOffresServicesCiviqueQueryGetter } from '../../../../src/application/queries/query-getters/find-all-offres-services-civique.query.getter'
import { ErreurHttp } from '../../../../src/building-blocks/types/domain-error'
import { failure, success } from '../../../../src/building-blocks/types/result'
import { Offre } from '../../../../src/domain/offre/offre'
import { EngagementClient } from '../../../../src/infrastructure/clients/engagement-client'
import { uneOffreServiceCiviqueDto } from '../../../fixtures/offre-service-civique.fixture'
import { expect, StubbedClass, stubClass } from '../../../utils'

describe('FindAllOffresServicesCiviqueQueryGetter', () => {
  let serviceCiviqueClient: StubbedClass<EngagementClient>
  let findAllOffresServicesCiviqueQueryGetter: FindAllOffresServicesCiviqueQueryGetter

  beforeEach(() => {
    serviceCiviqueClient = stubClass(EngagementClient)
    findAllOffresServicesCiviqueQueryGetter =
      new FindAllOffresServicesCiviqueQueryGetter(serviceCiviqueClient)
  })

  describe('.handle', () => {
    describe('Quand tout va bien', () => {
      it('cherche les missions de service civique par défaut', async () => {
        // Given
        const criteres: GetOffresEngagementQuery = {
          page: 1,
          limit: 50,
          dateDeDebutMaximum: '2022-02-17T10:00:00Z',
          lat: 48.86899229710103,
          lon: 2.3342718577284205,
          distance: 10,
          domaine: 'environnement'
        }
        const params = new URLSearchParams()
        params.append('type', 'volontariat_service_civique')
        params.append('limit', '50')
        params.append('skip', '0')
        params.append('lat', '48.86899229710103')
        params.append('lon', '2.3342718577284205')
        params.append('startAt', 'lt:2022-02-17T10:00:00.000Z')
        params.append('distance', '10km')
        params.append('domain', 'environnement')

        serviceCiviqueClient.get.resolves({
          status: 200,
          statusText: 'OK',
          headers: {},
          config: {} as never,
          data: {
            total: 312,
            hits: [uneOffreServiceCiviqueDto()]
          }
        })

        // When
        const result =
          await findAllOffresServicesCiviqueQueryGetter.handle(criteres)

        // Then
        expect(serviceCiviqueClient.get).to.have.been.calledWithExactly(
          'v0/mission/search',
          params
        )
        expect(result).to.be.deep.equal(
          success({
            total: 312,
            results: [
              {
                typeMission: Offre.Engagement.TypeMission.SERVICE_CIVIQUE,
                dateDeDebut: '2022-02-17T10:00:00.000Z',
                domaine: 'Informatique',
                id: 'unId',
                localisation: {
                  latitude: 3.4,
                  longitude: 1.2
                },
                organisation: 'orga de ouf',
                titre: 'unTitre',
                ville: 'paris'
              }
            ]
          })
        )
      })
      it('cherche un autre type de mission, avec la deuxième page', async () => {
        // Given
        const criteres: GetOffresEngagementQuery = {
          typeMission: Offre.Engagement.TypeMission.BENEVOLAT,
          page: 2,
          limit: 63,
          dateDeDebutMaximum: '2022-02-17T10:00:00Z',
          lat: 48.86899229710103,
          lon: 2.3342718577284205,
          distance: 10,
          dateDeCreationMinimum: '2022-02-17T10:00:00Z'
        }
        const params = new URLSearchParams()
        params.append('type', 'benevolat')
        params.append('limit', '63')
        params.append('skip', '63')
        params.append('lat', '48.86899229710103')
        params.append('lon', '2.3342718577284205')
        params.append('startAt', 'lt:2022-02-17T10:00:00.000Z')
        params.append('createdAt', 'gt:2022-02-17T10:00:00Z')
        params.append('distance', '10km')

        serviceCiviqueClient.get.resolves({
          status: 200,
          statusText: 'OK',
          headers: {},
          config: {} as never,
          data: {
            total: 312,
            hits: [{ ...uneOffreServiceCiviqueDto(), type: 'benevolat' }]
          }
        })

        // When
        const result =
          await findAllOffresServicesCiviqueQueryGetter.handle(criteres)

        // Then
        expect(serviceCiviqueClient.get).to.have.been.calledWithExactly(
          'v0/mission/search',
          params
        )
        expect(result).to.be.deep.equal(
          success({
            total: 312,
            results: [
              {
                typeMission: Offre.Engagement.TypeMission.BENEVOLAT,
                dateDeDebut: '2022-02-17T10:00:00.000Z',
                domaine: 'Informatique',
                id: 'unId',
                localisation: {
                  latitude: 3.4,
                  longitude: 1.2
                },
                organisation: 'orga de ouf',
                titre: 'unTitre',
                ville: 'paris'
              }
            ]
          })
        )
      })
    })
    describe('Quand il y a une erreur', () => {
      it('renvoie une failure http', async () => {
        // Given
        const criteres: GetOffresEngagementQuery = {
          page: 1,
          limit: 50
        }

        serviceCiviqueClient.get.rejects({
          response: {
            status: 400,
            data: {
              message: 'Bad request'
            }
          }
        })

        // When
        const result =
          await findAllOffresServicesCiviqueQueryGetter.handle(criteres)

        // Then
        expect(result).to.be.deep.equal(
          failure(new ErreurHttp('Bad request', 400))
        )
      })
    })
  })
})
