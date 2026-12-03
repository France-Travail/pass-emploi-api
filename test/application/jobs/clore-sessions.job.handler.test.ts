import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { createSandbox } from 'sinon'
import { CloreSessionsJobHandler } from 'src/application/jobs/clore-sessions.job.handler'
import { SessionMilo } from 'src/domain/milo/session.milo'
import { DateService } from 'src/utils/date-service'
import { expect, StubbedClass, stubClass } from 'test/utils'
import { Planificateur } from '../../../src/domain/planificateur'
import { SuiviJob } from '../../../src/domain/suivi-job'
import { uneDatetime } from '../../fixtures/date.fixture'

describe('CloreSessionsJobHandler', () => {
  let cloreSessionsJobHandler: CloreSessionsJobHandler
  let sessionMiloRepository: StubbedType<SessionMilo.Repository>
  let dateService: StubbedClass<DateService>

  const debutExecutionJob = uneDatetime()
  const dateCloture = uneDatetime().minus({ minute: 1 }).toJSDate()
  const job: Planificateur.Job<Planificateur.JobCloreSessions> = {
    type: Planificateur.JobType.CLORE_SESSIONS,
    dateExecution: uneDatetime().toJSDate(),
    contenu: {
      idsSessions: ['id-1', 'id-2'],
      idStructureMilo: 'id-structure',
      dateCloture
    }
  }

  beforeEach(() => {
    const sandbox = createSandbox()
    sessionMiloRepository = stubInterface(sandbox)
    dateService = stubClass(DateService)
    dateService.now.returns(debutExecutionJob)

    cloreSessionsJobHandler = new CloreSessionsJobHandler(
      dateService,
      sessionMiloRepository,
      stubInterface<SuiviJob.Service>(sandbox)
    )
  })

  describe('handle', () => {
    it('clôt les sessions de la structure à la date du job', async () => {
      // Given
      sessionMiloRepository.clore.resolves({
        nombreSessionsCloses: 2,
        nombreSessionsCreees: 1
      })

      // When
      await cloreSessionsJobHandler.handle(job)

      // Then
      expect(sessionMiloRepository.clore).to.have.been.calledOnceWithExactly(
        ['id-1', 'id-2'],
        'id-structure',
        { dateCloture, dateModification: debutExecutionJob }
      )
    })

    it('renvoie le résultat du job', async () => {
      // Given
      sessionMiloRepository.clore.resolves({
        nombreSessionsCloses: 2,
        nombreSessionsCreees: 1
      })

      // When
      const suiviJob = await cloreSessionsJobHandler.handle(job)

      // Then
      expect(suiviJob).to.deep.include({
        dateExecution: debutExecutionJob,
        jobType: 'CLORE_SESSIONS',
        nbErreurs: 0,
        resultat: { nombreSessionsCloses: 2, nombreSessionsCreees: 1 },
        succes: true
      })
    })
  })
})
