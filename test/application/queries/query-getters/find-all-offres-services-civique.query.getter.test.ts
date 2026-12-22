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
        params.append('startAt', 'lt:2022-02-17T10:00:00Z')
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
        // sinon compare mal deux URLSearchParams : on compare leur texte
        const [chemin, paramsEnvoyes] = serviceCiviqueClient.get.firstCall.args
        expect(chemin).to.equal('v0/mission/search')
        expect(paramsEnvoyes?.toString()).to.equal(params.toString())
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
                ville: 'paris',
                aDistance: false,
                rythme: undefined,
                activite: undefined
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
        params.append('startAt', 'lt:2022-02-17T10:00:00Z')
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
        // sinon compare mal deux URLSearchParams : on compare leur texte
        const [chemin, paramsEnvoyes] = serviceCiviqueClient.get.firstCall.args
        expect(chemin).to.equal('v0/mission/search')
        expect(paramsEnvoyes?.toString()).to.equal(params.toString())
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
                ville: 'paris',
                aDistance: false,
                rythme: undefined,
                activite: undefined
              }
            ]
          })
        )
      })
    })
    describe('Filtres des maquettes', () => {
      beforeEach(() => {
        serviceCiviqueClient.get.resolves({
          status: 200,
          statusText: 'OK',
          headers: {},
          config: {} as never,
          data: {
            total: 2,
            hits: [
              {
                ...uneOffreServiceCiviqueDto(),
                type: 'volontariat_sapeurs_pompiers',
                remote: 'full',
                schedule: '60 jours par an',
                activity: 'Secours'
              },
              {
                ...uneOffreServiceCiviqueDto(),
                type: 'volontariat_reserve_operationnelle'
              }
            ]
          }
        })
      })

      it('cherche plusieurs types et domaines, à distance, ouverts aux mineurs et accessibles PMR', async () => {
        // When
        await findAllOffresServicesCiviqueQueryGetter.handle({
          typeMission: [
            Offre.Engagement.TypeMission.VOLONTARIAT_SAPEURS_POMPIERS,
            Offre.Engagement.TypeMission.VOLONTARIAT_RESERVE_OPERATIONNELLE
          ],
          domaine: ['sante', 'numerique'],
          activite: 'Secours',
          aDistance: true,
          ouvertAuxMineurs: true,
          accessiblePMR: true
        })

        // Then
        const [, paramsEnvoyes] = serviceCiviqueClient.get.firstCall.args
        expect(paramsEnvoyes?.toString()).to.equal(
          new URLSearchParams([
            ['type', 'volontariat_sapeurs_pompiers'],
            ['type', 'volontariat_reserve_operationnelle'],
            ['limit', '50'],
            ['skip', '0'],
            ['domain', 'sante'],
            ['domain', 'numerique'],
            ['activity', 'Secours'],
            ['remote', 'full'],
            ['remote', 'possible'],
            ['openToMinors', 'yes'],
            ['reducedMobilityAccessible', 'yes']
          ]).toString()
        )
      })

      it('cherche les missions sur place', async () => {
        // When
        await findAllOffresServicesCiviqueQueryGetter.handle({
          typeMission: Offre.Engagement.TypeMission.BENEVOLAT,
          aDistance: false
        })

        // Then
        const [, paramsEnvoyes] = serviceCiviqueClient.get.firstCall.args
        expect(paramsEnvoyes?.getAll('remote')).to.deep.equal(['no', 'local'])
      })

      it('renvoie le type, la modalité, le rythme et l’activité de chaque mission', async () => {
        // When
        const result = await findAllOffresServicesCiviqueQueryGetter.handle({
          typeMission: [
            Offre.Engagement.TypeMission.VOLONTARIAT_SAPEURS_POMPIERS,
            Offre.Engagement.TypeMission.VOLONTARIAT_RESERVE_OPERATIONNELLE
          ]
        })

        // Then
        expect(result._isSuccess && result.data.results).to.deep.equal([
          {
            id: 'unId',
            typeMission:
              Offre.Engagement.TypeMission.VOLONTARIAT_SAPEURS_POMPIERS,
            titre: 'unTitre',
            dateDeDebut: '2022-02-17T10:00:00.000Z',
            domaine: 'Informatique',
            ville: 'paris',
            organisation: 'orga de ouf',
            aDistance: true,
            rythme: '60 jours par an',
            activite: 'Secours',
            localisation: { latitude: 3.4, longitude: 1.2 }
          },
          {
            id: 'unId',
            typeMission:
              Offre.Engagement.TypeMission.VOLONTARIAT_RESERVE_OPERATIONNELLE,
            titre: 'unTitre',
            dateDeDebut: '2022-02-17T10:00:00.000Z',
            domaine: 'Informatique',
            ville: 'paris',
            organisation: 'orga de ouf',
            aDistance: false,
            rythme: undefined,
            activite: undefined,
            localisation: { latitude: 3.4, longitude: 1.2 }
          }
        ])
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
