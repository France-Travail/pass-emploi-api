import { HttpStatus, INestApplication } from '@nestjs/common'
import * as request from 'supertest'
import { GetDetailOffreEngagementQueryHandler } from '../../../src/application/queries/get-detail-offre-engagement.query.handler'
import { GetOffresEngagementQueryHandler } from '../../../src/application/queries/get-offres-engagement.query.handler'
import { NonTrouveError } from '../../../src/building-blocks/types/domain-error'
import { failure, success } from '../../../src/building-blocks/types/result'
import { Offre } from '../../../src/domain/offre/offre'
import { unHeaderAuthorization } from '../../fixtures/authentification.fixture'
import {
  unDetailOffreEngagementQueryModel,
  uneOffreEngagementQueryModel
} from '../../fixtures/query-models/offre-service-civique.query-model.fixtures'
import { expect, StubbedClass } from '../../utils'
import { ensureUserAuthenticationFailsIfInvalid } from '../../utils/ensure-user-authentication-fails-if-invalid'
import { getApplicationWithStubbedDependencies } from '../../utils/module-for-testing'

describe('OffresEngagementController', () => {
  let getOffresEngagementQueryHandler: StubbedClass<GetOffresEngagementQueryHandler>
  let getDetailOffreEngagementQueryHandler: StubbedClass<GetDetailOffreEngagementQueryHandler>
  let app: INestApplication

  before(async () => {
    app = await getApplicationWithStubbedDependencies()
    getOffresEngagementQueryHandler = app.get(GetOffresEngagementQueryHandler)
    getDetailOffreEngagementQueryHandler = app.get(
      GetDetailOffreEngagementQueryHandler
    )
  })

  describe('GET /offres-engagement', () => {
    it('cherche les missions du type demandé et les renvoie avec la pagination', async () => {
      // Given
      const offre = uneOffreEngagementQueryModel(
        Offre.Engagement.TypeMission.BENEVOLAT
      )
      getOffresEngagementQueryHandler.execute.resolves(
        success({
          pagination: { total: 312 },
          results: [offre]
        })
      )

      // When
      await request(app.getHttpServer())
        .get('/offres-engagement')
        .set('authorization', unHeaderAuthorization())
        .query({
          typeMission: 'benevolat',
          page: '2',
          limit: '20',
          lat: '48.86',
          lon: '2.33',
          distance: '10',
          domaine: 'environnement'
        })
        // Then
        .expect(HttpStatus.OK)
        .expect({
          pagination: { total: 312 },
          results: [offre]
        })

      expect(
        getOffresEngagementQueryHandler.execute
      ).to.have.been.calledWithMatch({
        typeMission: [Offre.Engagement.TypeMission.BENEVOLAT],
        page: 2,
        limit: 20,
        lat: 48.86,
        lon: 2.33,
        distance: 10,
        domaine: ['environnement']
      })
    })

    it('cherche plusieurs types et domaines avec les filtres des maquettes', async () => {
      // Given
      getOffresEngagementQueryHandler.execute.resolves(
        success({ pagination: { total: 0 }, results: [] })
      )

      // When
      await request(app.getHttpServer())
        .get(
          '/offres-engagement?typeMission=volontariat_sapeurs_pompiers&typeMission=volontariat_reserve_operationnelle&domaine=sante&domaine=numerique&activite=Secours&aDistance=false&ouvertAuxMineurs=true&accessiblePMR=true'
        )
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.OK)

      expect(
        getOffresEngagementQueryHandler.execute
      ).to.have.been.calledWithMatch({
        typeMission: [
          Offre.Engagement.TypeMission.VOLONTARIAT_SAPEURS_POMPIERS,
          Offre.Engagement.TypeMission.VOLONTARIAT_RESERVE_OPERATIONNELLE
        ],
        domaine: ['sante', 'numerique'],
        activite: 'Secours',
        aDistance: false,
        ouvertAuxMineurs: true,
        accessiblePMR: true
      })
    })

    it("cherche les missions de service civique quand aucun type n'est donné", async () => {
      // Given
      getOffresEngagementQueryHandler.execute.resolves(
        success({ pagination: { total: 0 }, results: [] })
      )

      // When
      await request(app.getHttpServer())
        .get('/offres-engagement')
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.OK)

      expect(
        getOffresEngagementQueryHandler.execute
      ).to.have.been.calledWithMatch({
        typeMission: [Offre.Engagement.TypeMission.SERVICE_CIVIQUE]
      })
    })

    it('renvoie 400 quand le type de mission est inconnu', async () => {
      // When
      await request(app.getHttpServer())
        .get('/offres-engagement')
        .set('authorization', unHeaderAuthorization())
        .query({ typeMission: 'volontariat_service_civique' })
        // Then
        .expect(HttpStatus.BAD_REQUEST)
    })

    it("renvoie 400 quand l'un des types de mission est inconnu", async () => {
      // When
      await request(app.getHttpServer())
        .get('/offres-engagement?typeMission=benevolat&typeMission=pompier')
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.BAD_REQUEST)
    })

    ensureUserAuthenticationFailsIfInvalid('get', '/offres-engagement')
  })

  describe('GET /offres-engagement/:idOffre', () => {
    it("renvoie le détail avec l'id et le type de mission", async () => {
      // Given
      const detail = unDetailOffreEngagementQueryModel(
        Offre.Engagement.TypeMission.VOLONTARIAT_SAPEURS_POMPIERS
      )
      getDetailOffreEngagementQueryHandler.execute.resolves(success(detail))

      // When
      await request(app.getHttpServer())
        .get('/offres-engagement/plopplop')
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.OK)
        .expect(detail)

      expect(
        getDetailOffreEngagementQueryHandler.execute
      ).to.have.been.calledWithMatch({ idOffre: 'plopplop' })
    })

    it("renvoie 404 quand la mission n'existe pas", async () => {
      // Given
      getDetailOffreEngagementQueryHandler.execute.resolves(
        failure(new NonTrouveError('OffreEngagement', 'plopplop'))
      )

      // When
      await request(app.getHttpServer())
        .get('/offres-engagement/plopplop')
        .set('authorization', unHeaderAuthorization())
        // Then
        .expect(HttpStatus.NOT_FOUND)
    })

    ensureUserAuthenticationFailsIfInvalid('get', '/offres-engagement/123')
  })
})
