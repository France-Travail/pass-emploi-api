import { HttpStatus, INestApplication } from '@nestjs/common'
import {
  GetOffresEngagementQueryHandler,
  GetOffresEngagementQuery
} from 'src/application/queries/get-offres-engagement.query.handler'
import * as request from 'supertest'
import {
  GetDetailOffreEngagementQuery,
  GetDetailOffreEngagementQueryHandler
} from '../../../src/application/queries/get-detail-offre-engagement.query.handler'
import {
  ErreurHttp,
  NonTrouveError
} from '../../../src/building-blocks/types/domain-error'
import { failure, success } from '../../../src/building-blocks/types/result'
import { Offre } from '../../../src/domain/offre/offre'
import { unHeaderAuthorization } from '../../fixtures/authentification.fixture'
import {
  offresServicesCiviqueQueryModel,
  unDetailOffreEngagementQueryModel,
  unDetailOffreServiceCiviqueQuerymodel,
  uneOffreEngagementQueryModel
} from '../../fixtures/query-models/offre-service-civique.query-model.fixtures'
import { expect, StubbedClass } from '../../utils'
import { ensureUserAuthenticationFailsIfInvalid } from '../../utils/ensure-user-authentication-fails-if-invalid'
import { getApplicationWithStubbedDependencies } from '../../utils/module-for-testing'

describe('ServicesCiviqueController', () => {
  let getServicesCiviqueQueryHandler: StubbedClass<GetOffresEngagementQueryHandler>
  let getDetailServiceCiviqueQueryHandler: StubbedClass<GetDetailOffreEngagementQueryHandler>
  let app: INestApplication

  before(async () => {
    app = await getApplicationWithStubbedDependencies()
    getServicesCiviqueQueryHandler = app.get(GetOffresEngagementQueryHandler)
    getDetailServiceCiviqueQueryHandler = app.get(
      GetDetailOffreEngagementQueryHandler
    )
  })

  describe('GET /services-civique', () => {
    describe('quand tout va bien', () => {
      it('recherche les services civiques et les renvoie sans le type de mission', async () => {
        // Given
        const findServicesCiviqueQuery = {
          page: '1',
          limit: '50',
          dateDeDebutMaximum: '2022-02-17T10:00:00Z',
          dateDeDebutMinimum: '2022-02-17T10:00:00Z',
          lat: '48.86899229710103',
          lon: '2.3342718577284205',
          distance: '10',
          domaine: 'environnement'
        }
        const expectedQuery: GetOffresEngagementQuery = {
          typeMission: Offre.Engagement.TypeMission.SERVICE_CIVIQUE,
          page: 1,
          limit: 50,
          dateDeDebutMaximum: '2022-02-17T10:00:00Z',
          dateDeDebutMinimum: '2022-02-17T10:00:00Z',
          lat: 48.86899229710103,
          lon: 2.3342718577284205,
          distance: 10,
          domaine: 'environnement'
        }

        const serviceCiviqueQueryModels = offresServicesCiviqueQueryModel()

        getServicesCiviqueQueryHandler.execute.resolves(
          success({
            pagination: { total: 1 },
            results: [uneOffreEngagementQueryModel()]
          })
        )

        // When
        await request(app.getHttpServer())
          .get('/services-civique')
          .set('authorization', unHeaderAuthorization())
          .query(findServicesCiviqueQuery)
          // Then
          .expect(HttpStatus.OK)
          .expect(serviceCiviqueQueryModels)

        expect(getServicesCiviqueQueryHandler.execute).to.have.been.calledWith(
          expectedQuery
        )
      })
    })

    describe('quand il y a une failure http', () => {
      it('retourne une erreur http', async () => {
        // Given
        const findServicesCiviqueQuery = {
          page: '1',
          limit: '50',
          dateDeDebutMaximum: '2022-02-17T10:00:00Z',
          dateDeDebutMinimum: '2022-02-17T10:00:00Z',
          lat: '48.86899229710103',
          lon: '2.3342718577284205',
          distance: '10',
          domaine: 'environnement'
        }

        getServicesCiviqueQueryHandler.execute.resolves(
          failure(new ErreurHttp('Bad request', 400))
        )

        // When
        await request(app.getHttpServer())
          .get('/services-civique')
          .set('authorization', unHeaderAuthorization())
          .query(findServicesCiviqueQuery)
          // Then
          .expect(HttpStatus.BAD_REQUEST)
      })
    })
    ensureUserAuthenticationFailsIfInvalid('get', '/services-civique')
  })

  describe('GET /v2/services-civique', () => {
    describe('quand tout va bien', () => {
      it('recherche les services civiques et les renvoie avec les info de pagination', async () => {
        // Given
        const findServicesCiviqueQuery = {
          page: '1',
          limit: '50',
          dateDeDebutMaximum: '2022-02-17T10:00:00Z',
          dateDeDebutMinimum: '2022-02-17T10:00:00Z',
          lat: '48.86899229710103',
          lon: '2.3342718577284205',
          distance: '10',
          domaine: 'environnement'
        }
        const expectedQuery: GetOffresEngagementQuery = {
          typeMission: Offre.Engagement.TypeMission.SERVICE_CIVIQUE,
          page: 1,
          limit: 50,
          dateDeDebutMaximum: '2022-02-17T10:00:00Z',
          dateDeDebutMinimum: '2022-02-17T10:00:00Z',
          lat: 48.86899229710103,
          lon: 2.3342718577284205,
          distance: 10,
          domaine: 'environnement'
        }

        const serviceCiviqueQueryModels = offresServicesCiviqueQueryModel()

        getServicesCiviqueQueryHandler.execute.resolves(
          success({
            pagination: { total: 1 },
            results: [uneOffreEngagementQueryModel()]
          })
        )

        // When
        await request(app.getHttpServer())
          .get('/v2/services-civique')
          .set('authorization', unHeaderAuthorization())
          .query({ ...findServicesCiviqueQuery, avecDonneesPagination: true })
          // Then
          .expect(HttpStatus.OK)
          .expect({
            pagination: { total: 1 },
            results: serviceCiviqueQueryModels
          })

        expect(getServicesCiviqueQueryHandler.execute).to.have.been.calledWith(
          expectedQuery
        )
      })
    })

    describe('quand il y a une failure http', () => {
      it('retourne une erreur http', async () => {
        // Given
        const findServicesCiviqueQuery = {
          page: '1',
          limit: '50',
          dateDeDebutMaximum: '2022-02-17T10:00:00Z',
          dateDeDebutMinimum: '2022-02-17T10:00:00Z',
          lat: '48.86899229710103',
          lon: '2.3342718577284205',
          distance: '10',
          domaine: 'environnement'
        }

        getServicesCiviqueQueryHandler.execute.resolves(
          failure(new ErreurHttp('Bad request', 400))
        )

        // When
        await request(app.getHttpServer())
          .get('/v2/services-civique')
          .set('authorization', unHeaderAuthorization())
          .query(findServicesCiviqueQuery)
          // Then
          .expect(HttpStatus.BAD_REQUEST)
      })
    })
    ensureUserAuthenticationFailsIfInvalid('get', '/v2/services-civique')
  })

  describe('GET /services-civique/:idOffreEngagement', () => {
    const query: GetDetailOffreEngagementQuery = {
      idOffre: '1'
    }
    describe('quand tout va bien', () => {
      it("renvoie le détail sans l'id ni le type de mission", async () => {
        // Given
        getDetailServiceCiviqueQueryHandler.execute.resolves(
          success(unDetailOffreEngagementQueryModel())
        )

        // When
        await request(app.getHttpServer())
          .get(`/services-civique/${query.idOffre}`)
          .set('authorization', unHeaderAuthorization())
          // Then
          .expect(HttpStatus.OK)
          .expect(unDetailOffreServiceCiviqueQuerymodel())
      })
    })
    describe('quand il y a une failure http', () => {
      it('retourne une erreur http', async () => {
        // Given
        getDetailServiceCiviqueQueryHandler.execute.resolves(
          failure(new ErreurHttp('Bad request', 400))
        )

        // When
        await request(app.getHttpServer())
          .get(`/services-civique/${query.idOffre}`)
          .set('authorization', unHeaderAuthorization())

          // Then
          .expect(HttpStatus.BAD_REQUEST)
      })
    })
    describe('quand l"offre n"existe pas', () => {
      it('retourne une erreur not found', async () => {
        // Given
        getDetailServiceCiviqueQueryHandler.execute.resolves(
          failure(new NonTrouveError('OffreServiceCivique', query.idOffre))
        )

        // When
        await request(app.getHttpServer())
          .get(`/services-civique/${query.idOffre}`)
          .set('authorization', unHeaderAuthorization())

          // Then
          .expect(HttpStatus.NOT_FOUND)
      })
    })
    ensureUserAuthenticationFailsIfInvalid('get', '/services-civique/123')
  })
})
