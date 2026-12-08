import { ConfigService } from '@nestjs/config'
import { expect } from 'chai'
import { Configuration } from '../../../src/config/configuration'
import { Planificateur } from '../../../src/domain/planificateur'
import { PlanificateurRedisRepository } from '../../../src/infrastructure/repositories/planificateur-redis.repository'

describe('PlanificateurRedisRepository', () => {
  let planificateur: PlanificateurRedisRepository

  beforeEach(async () => {
    planificateur = new PlanificateurRedisRepository(
      new ConfigService<Configuration, true>({
        redisUrl: process.env.REDIS_URL
      })
    )
    await planificateur.queue.obliterate({ force: true })
  })
  afterEach(() => planificateur.onModuleDestroy())

  it('planifie le cron une seule fois, même au redémarrage du worker', async () => {
    const cron = {
      type: Planificateur.JobType.RAPPELS_ACTIONS,
      expression: '0 8 * * *'
    }

    await planificateur.ajouterCronJob(cron)
    await planificateur.ajouterCronJob(cron)

    const crons = await planificateur.queue.getRepeatableJobs()
    expect(
      crons.map(c => ({ id: c.id, cron: c.cron, tz: c.tz }))
    ).to.deep.equal([
      { id: 'RAPPELS_ACTIONS', cron: '0 8 * * *', tz: 'Europe/Paris' }
    ])
  })

  it('remplace le cron quand son expression change', async () => {
    await planificateur.ajouterCronJob({
      type: Planificateur.JobType.RAPPELS_ACTIONS,
      expression: '0 8 * * *'
    })
    await planificateur.ajouterCronJob({
      type: Planificateur.JobType.RAPPELS_ACTIONS,
      expression: '0 9 * * *'
    })

    const crons = await planificateur.queue.getRepeatableJobs()
    expect(crons.map(c => c.cron)).to.deep.equal(['0 9 * * *'])
  })

  it('transmet les jobs de la file au handler', async () => {
    const recu = new Promise<Planificateur.Job>(resolve =>
      planificateur.subscribe(async job => resolve(job))
    )

    await planificateur.queue.add({
      type: Planificateur.JobType.RAPPELS_ACTIONS
    })

    expect(await recu).to.deep.equal({
      type: Planificateur.JobType.RAPPELS_ACTIONS
    })
  })
})
