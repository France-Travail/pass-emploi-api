import { ConfigService } from '@nestjs/config'
import { expect } from 'chai'
import * as sinon from 'sinon'
import { NotifierRappelsActionsJobHandler } from '../../src/application/jobs/notifier-rappels-actions.job.handler'
import { WorkerService } from '../../src/application/worker.service'
import { Configuration } from '../../src/config/configuration'
import { Planificateur } from '../../src/domain/planificateur'

describe('WorkerService', () => {
  let planificateurRepository: sinon.SinonStubbedInstance<Planificateur.Repository>
  let jobHandler: sinon.SinonStubbedInstance<NotifierRappelsActionsJobHandler>
  let workerService: WorkerService

  beforeEach(() => {
    planificateurRepository = {
      ajouterCronJob: sinon.stub<[Planificateur.CronJob]>().resolves(),
      subscribe: sinon.stub()
    }
    jobHandler = sinon.createStubInstance(NotifierRappelsActionsJobHandler)
    const configService = new ConfigService<Configuration, true>({
      rappelsActions: { cron: '0 8 * * *' }
    })
    workerService = new WorkerService(
      planificateurRepository,
      jobHandler,
      configService
    )
  })

  it('planifie le cron des rappels puis écoute la file', async () => {
    await workerService.demarrer()

    sinon.assert.calledOnceWithExactly(planificateurRepository.ajouterCronJob, {
      type: Planificateur.JobType.RAPPELS_ACTIONS,
      expression: '0 8 * * *'
    })
    sinon.assert.calledOnce(planificateurRepository.subscribe)
    expect(
      planificateurRepository.ajouterCronJob.calledBefore(
        planificateurRepository.subscribe
      )
    ).to.be.true
  })

  it('aiguille un job de rappels vers son handler', async () => {
    await workerService.traiter({ type: Planificateur.JobType.RAPPELS_ACTIONS })

    sinon.assert.calledOnce(jobHandler.handle)
  })

  it('rejette un type de job inconnu', async () => {
    const job = { type: 'INCONNU' as Planificateur.JobType }

    await workerService.traiter(job).then(
      () => expect.fail('aurait dû échouer'),
      e => expect(e.message).to.equal('Aucun handler pour le job INCONNU')
    )
  })
})
