import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import { expect } from 'chai'
import nock from 'nock'
import * as sinon from 'sinon'
import * as request from 'supertest'
import { AppModule } from '../../../src/app.module'
import { DateService } from '../../../src/building-blocks/date.service'
import { NotificationServiceToken } from '../../../src/domain/notification'
import { PlanificateurRepositoryToken } from '../../../src/domain/planificateur'
import { JeuneSqlRepository } from '../../../src/infrastructure/repositories/jeune-sql.repository.db'
import { ConseillerSqlModel } from '../../../src/infrastructure/sequelize/models/conseiller.sql-model'
import { configurerWeb } from '../../../src/main'
import { dateServiceFige, uneAction, unJeune } from '../../fixtures'
import { getDatabase } from '../../utils/database'
import { demarrerFournisseurOidc, SignerJeton } from '../../utils/oidc'
import { ActionSqlRepository } from '../../../src/infrastructure/repositories/action-sql.repository.db'
import { Action } from '../../../src/domain/action'

// Bout en bout : vrai Postgres, vraie vérification des JWT. Seuls Firebase et Redis,
// inutiles au process web, sont remplacés.
describe('API', () => {
  const database = getDatabase()
  let app: INestApplication
  let signer: SignerJeton
  let jeune1: string
  let conseiller1: string
  let conseiller2: string

  before(async () => {
    signer = await demarrerFournisseurOidc()
    jeune1 = await signer({ userId: 'jeune-1', userType: 'JEUNE' })
    conseiller1 = await signer({
      userId: 'conseiller-1',
      userType: 'CONSEILLER'
    })
    conseiller2 = await signer({
      userId: 'conseiller-2',
      userType: 'CONSEILLER'
    })
  })
  after(() => nock.cleanAll())

  beforeEach(async () => {
    await ConseillerSqlModel.bulkCreate([
      { id: 'conseiller-1', prenom: 'Nils', nom: 'Tavernier' },
      { id: 'conseiller-2', prenom: 'Albert', nom: 'Durant' }
    ])
    const jeuneRepository = new JeuneSqlRepository(database)
    await jeuneRepository.save(unJeune({ id: 'jeune-1', nom: 'Girac' }))
    await jeuneRepository.save(
      unJeune({ id: 'jeune-2', prenom: 'Lucie', nom: 'Martin' })
    )
    await new ActionSqlRepository(database).save(
      uneAction({ statut: Action.Statut.TERMINEE })
    )

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DateService)
      .useValue(dateServiceFige())
      .overrideProvider(NotificationServiceToken)
      .useValue({ envoyer: sinon.stub() })
      .overrideProvider(PlanificateurRepositoryToken)
      .useValue({ ajouterCronJob: sinon.stub(), subscribe: sinon.stub() })
      .compile()
    app = configurerWeb(moduleRef.createNestApplication({ logger: false }))
    await app.init()
  })
  afterEach(() => app.close())

  const api = () => request(app.getHttpServer())
  const bearer = (jeton: string) => ({ Authorization: `Bearer ${jeton}` })

  it('refuse un appel sans jeton', async () => {
    await api().get('/jeunes/jeune-1/actions').expect(401)
  })

  it('crée, lit, modifie puis supprime une action', async () => {
    const creation = await api()
      .post('/jeunes/jeune-1/actions')
      .set(bearer(conseiller1))
      .send({ contenu: "Appeler l'entreprise", dateEcheance: '2026-12-10' })
      .expect(201)
    const url = `/actions/${creation.body.id}`

    const lecture = await api().get(url).set(bearer(jeune1)).expect(200)
    expect(lecture.body).to.include({
      contenu: "Appeler l'entreprise",
      statut: 'PAS_COMMENCEE',
      dateEcheance: '2026-12-10T00:00:00.000+01:00'
    })
    expect(lecture.body.createur).to.deep.equal({
      id: 'conseiller-1',
      type: 'CONSEILLER'
    })

    await api()
      .patch(url)
      .set(bearer(jeune1))
      .send({ statut: 'EN_COURS' })
      .expect(204)
    const liste = await api()
      .get('/jeunes/jeune-1/actions')
      .set(bearer(conseiller1))
      .expect(200)
    expect(liste.body.map((a: { statut: string }) => a.statut)).to.deep.equal([
      'TERMINEE',
      'EN_COURS'
    ])

    await api().delete(url).set(bearer(conseiller1)).expect(204)
    await api().get(url).set(bearer(jeune1)).expect(404)
  })

  it("interdit à un conseiller les actions d'un jeune qu'il ne suit pas", async () => {
    await api()
      .get('/jeunes/jeune-1/actions')
      .set(bearer(conseiller2))
      .expect(403)
  })

  it('refuse un payload invalide', async () => {
    await api()
      .post('/jeunes/jeune-1/actions')
      .set(bearer(jeune1))
      .send({ contenu: '', dateEcheance: 'pas une date' })
      .expect(400)
  })

  it("refuse de reporter l'échéance d'une action dans le passé", async () => {
    await api()
      .patch(`/actions/${uneAction().id}`)
      .set(bearer(jeune1))
      .send({ dateEcheance: '2020-01-01' })
      .expect(400)
  })

  it('refuse de supprimer une action terminée', async () => {
    await api()
      .delete(`/actions/${uneAction().id}`)
      .set(bearer(jeune1))
      .expect(400)
  })

  it('liste le portefeuille du conseiller', async () => {
    const response = await api()
      .get('/conseillers/conseiller-1/jeunes')
      .set(bearer(conseiller1))
      .expect(200)

    expect(response.body).to.deep.equal([
      { id: 'jeune-1', prenom: 'Kenji', nom: 'Girac' },
      { id: 'jeune-2', prenom: 'Lucie', nom: 'Martin' }
    ])
    await api()
      .get('/conseillers/conseiller-1/jeunes')
      .set(bearer(conseiller2))
      .expect(403)
  })

  it('enregistre le token push du jeune', async () => {
    await api()
      .put('/jeunes/jeune-1/configuration-application')
      .set(bearer(jeune1))
      .send({ registration_token: 'token-fcm' })
      .expect(200)

    const jeune = await new JeuneSqlRepository(database).get('jeune-1')
    expect(jeune?.pushNotificationToken).to.equal('token-fcm')
  })
})
