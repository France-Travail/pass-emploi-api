import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { expect } from 'chai'
import * as request from 'supertest'
import { AppModule } from '../../../src/app.module'
import { DateService } from '../../../src/building-blocks/date.service'
import { configurer } from '../../../src/main'
import { dateServiceFige } from '../../fixtures'

// Bout en bout sur le jeu de données de démo (cf. donnees-de-demo.ts) :
// conseiller-1 suit jeune-1 et jeune-2, conseiller-2 suit jeune-3.
describe('ActionsController', () => {
  let app: INestApplication

  const enTantQue = (type: string, id: string) => ({
    'x-utilisateur-type': type,
    'x-utilisateur-id': id
  })
  const jeune1 = enTantQue('JEUNE', 'jeune-1')
  const conseiller1 = enTantQue('CONSEILLER', 'conseiller-1')
  const conseiller2 = enTantQue('CONSEILLER', 'conseiller-2')

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DateService)
      .useValue(dateServiceFige())
      .compile()
    app = configurer(moduleRef.createNestApplication({ logger: false }))
    await app.init()
  })

  afterEach(() => app.close())

  it('refuse un appel non authentifié', async () => {
    await request(app.getHttpServer())
      .get('/jeunes/jeune-1/actions')
      .expect(401)
  })

  it('refuse un utilisateur inconnu', async () => {
    await request(app.getHttpServer())
      .get('/jeunes/jeune-1/actions')
      .set(enTantQue('JEUNE', 'jeune-inconnu'))
      .expect(401)
  })

  it('liste les actions du jeune, triées par échéance', async () => {
    const response = await request(app.getHttpServer())
      .get('/jeunes/jeune-1/actions')
      .set(jeune1)
      .expect(200)

    expect(response.body.map((a: { id: string }) => a.id)).to.deep.equal([
      'action-1',
      'action-2',
      'action-3'
    ])
  })

  it("interdit à un conseiller les actions d'un jeune qu'il ne suit pas", async () => {
    await request(app.getHttpServer())
      .get('/jeunes/jeune-1/actions')
      .set(conseiller2)
      .expect(403)
  })

  it('crée, lit, modifie puis supprime une action (conseiller)', async () => {
    const server = app.getHttpServer()

    const creation = await request(server)
      .post('/jeunes/jeune-1/actions')
      .set(conseiller1)
      .send({ contenu: "Appeler l'entreprise", dateEcheance: '2026-12-10' })
      .expect(201)
    const url = `/actions/${creation.body.id}`

    const lecture = await request(server).get(url).set(jeune1).expect(200)
    expect(lecture.body).to.include({
      contenu: "Appeler l'entreprise",
      statut: 'PAS_COMMENCEE',
      dateEcheance: '2026-12-10T00:00:00.000+01:00'
    })
    expect(lecture.body.createur).to.deep.equal({
      id: 'conseiller-1',
      type: 'CONSEILLER'
    })

    await request(server)
      .patch(url)
      .set(jeune1)
      .send({ statut: 'EN_COURS' })
      .expect(204)
    const apresModif = await request(server).get(url).set(jeune1).expect(200)
    expect(apresModif.body.statut).to.equal('EN_COURS')

    await request(server).delete(url).set(conseiller1).expect(204)
    await request(server).get(url).set(jeune1).expect(404)
  })

  it('refuse un payload invalide', async () => {
    await request(app.getHttpServer())
      .post('/jeunes/jeune-1/actions')
      .set(jeune1)
      .send({ contenu: '', dateEcheance: 'pas une date' })
      .expect(400)
  })

  it('refuse une échéance passée', async () => {
    await request(app.getHttpServer())
      .post('/jeunes/jeune-1/actions')
      .set(jeune1)
      .send({ contenu: 'Trop tard', dateEcheance: '2026-12-01' })
      .expect(400)
  })

  it('refuse de supprimer une action terminée', async () => {
    await request(app.getHttpServer())
      .delete('/actions/action-3')
      .set(jeune1)
      .expect(400)
  })
})
