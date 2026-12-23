import { Duration } from 'luxon'
import { createClient } from 'redis'
import {
  PlanificateurRedisRepository,
  REDIS_QUEUE_NAME
} from 'src/infrastructure/repositories/planificateur-redis.repository.db'
import { Planificateur } from '../../../src/domain/planificateur'
import { DateService } from '../../../src/utils/date-service'
import { uneDatetime } from '../../fixtures/date.fixture'
import { expect, stubClass } from '../../utils'
import { testConfig } from '../../utils/module-for-testing'
import { RedisClient } from '../../utils/types'
import { getDatabase } from '../../utils/database-for-testing'
import JobFake = Planificateur.JobFake

describe('PlanificateurRedisRepository', () => {
  let planificateurRedisRepository: PlanificateurRedisRepository
  let redisClient: RedisClient
  const maintenant = uneDatetime()
  const dateService = stubClass(DateService)

  beforeEach(async () => {
    await getDatabase().cleanRedis()
    const redisUrl = testConfig().get('redis').url
    redisClient = createClient({
      url: redisUrl
    })
    await redisClient.connect()
    dateService.now.returns(maintenant)

    planificateurRedisRepository = new PlanificateurRedisRepository(
      testConfig(),
      dateService
    )
    await planificateurRedisRepository.isQueueReady()
  })

  afterEach(async () => {
    await redisClient.disconnect()
  })

  after(async () => {
    await planificateurRedisRepository.disconnect()
  })

  describe('ajouterJob', () => {
    describe('si le redis est accessible', () => {
      it('créée un job', async () => {
        // Given
        const job: Planificateur.Job<Planificateur.JobRendezVous> = {
          dateExecution: maintenant.plus({ days: 2 }).toJSDate(),
          type: Planificateur.JobType.RENDEZVOUS,
          contenu: {
            idRendezVous: 'id'
          }
        }

        // When
        const jobId = await planificateurRedisRepository.ajouterJob(job)

        // Then
        const redisJob = await redisClient.hGetAll(
          `bull:${REDIS_QUEUE_NAME}:${jobId}`
        )
        expect(
          Duration.fromMillis(parseInt(redisJob.delay)).as('day')
        ).to.equal(2)
      })
      it('créée un job avec id custom', async () => {
        // Given
        const job: Planificateur.Job<Planificateur.JobRendezVous> = {
          dateExecution: maintenant.plus({ days: 2 }).toJSDate(),
          type: Planificateur.JobType.RENDEZVOUS,
          contenu: {
            idRendezVous: 'id'
          }
        }
        const idJob = 'test'

        // When
        const jobId = await planificateurRedisRepository.ajouterJob(job, idJob)

        // Then
        const redisJob = await redisClient.hGetAll(
          `bull:${REDIS_QUEUE_NAME}:${idJob}`
        )
        expect(
          Duration.fromMillis(parseInt(redisJob.delay)).as('day')
        ).to.equal(2)
        expect(jobId).to.equal(idJob)
      })
    })
  })

  describe('supprimerTousLesJobs', () => {
    describe('si le redis est accessible', () => {
      it('supprime les jobs', async () => {
        // Given
        const job: Planificateur.Job<Planificateur.JobRendezVous> = {
          dateExecution: maintenant.plus({ days: 2 }).toJSDate(),
          type: Planificateur.JobType.RENDEZVOUS,
          contenu: {
            idRendezVous: 'id'
          }
        }
        await planificateurRedisRepository.ajouterJob(job)

        // When
        await planificateurRedisRepository.supprimerLesJobs()

        // Then
        const redisJob = await redisClient.hGetAll(`bull:${REDIS_QUEUE_NAME}:1`)
        expect(redisJob).to.deep.equal({})
      })

      it('ne supprime pas les crons ni leur prochaine exécution', async () => {
        // Given
        const cron: Planificateur.CronJob = {
          type: Planificateur.JobType.SUIVRE_FILE_EVENEMENTS_MILO,
          expression: '*/15 * * * *'
        }
        await planificateurRedisRepository.ajouterCronJob(cron)
        const job: Planificateur.Job<Planificateur.JobRendezVous> = {
          dateExecution: maintenant.plus({ days: 2 }).toJSDate(),
          type: Planificateur.JobType.RENDEZVOUS,
          contenu: {
            idRendezVous: 'id'
          }
        }
        const idJob = await planificateurRedisRepository.ajouterJob(job)

        // When
        await planificateurRedisRepository.supprimerLesJobs()

        // Then
        const queue = planificateurRedisRepository.getQueue()
        const crons = await queue.getRepeatableJobs()
        expect(crons.map(({ id }) => id)).to.deep.equal([cron.type])
        const jobsRestants = await queue.getJobs(['waiting', 'delayed'])
        expect(jobsRestants.map(({ data }) => data.type)).to.deep.equal([
          cron.type
        ])
        expect(await queue.getJob(idJob)).to.equal(null)
      })
    })
  })

  describe('supprimerLesJobsPasses', () => {
    describe('si le redis est accessible', () => {
      it('retourne les stats avec les deux compteurs à zéro quand aucun job ancien', async () => {
        // When
        const stats =
          await planificateurRedisRepository.supprimerLesJobsPasses()

        // Then
        expect(stats).to.deep.equal({
          nbJobsNettoyes: 0,
          nbJobsEnEchecNettoyes: 0
        })
      })
    })
  })

  describe('supprimerJobsSelonPattern', () => {
    describe('si le redis est accessible', () => {
      it('supprime les jobs avec id', async () => {
        // Given
        const job: Planificateur.Job<Planificateur.JobRendezVous> = {
          dateExecution: maintenant.plus({ days: 2 }).toJSDate(),
          type: Planificateur.JobType.RENDEZVOUS,
          contenu: {
            idRendezVous: 'id'
          }
        }
        const idJob = 'test'
        await planificateurRedisRepository.ajouterJob(job, idJob)

        // When
        await planificateurRedisRepository.supprimerLesJobsSelonPattern(idJob)

        // Then
        const redisJob = await redisClient.hGetAll(
          `bull:${REDIS_QUEUE_NAME}:${idJob}`
        )
        expect(redisJob).to.deep.equal({})
      })
    })
  })

  describe('createCron', () => {
    describe('si le redis est accessible', () => {
      it('créée un cron', async () => {
        // Given
        const cron: Planificateur.CronJob = {
          type: Planificateur.JobType.NOUVELLES_OFFRES_EMPLOI,
          expression: '* * * * *'
        }

        // When
        await planificateurRedisRepository.ajouterCronJob(cron)

        // Then
        const crons =
          await planificateurRedisRepository.queue.getRepeatableJobs()
        expect(crons.length).to.equal(1)
        expect(crons[0].id).to.equal(cron.type)
        expect(crons[0].cron).to.equal(cron.expression)
      })
    })
  })

  describe('supprimerLesCrons', () => {
    describe('si le redis est accessible', () => {
      it('supprime les crons', async () => {
        // Given
        const cron: Planificateur.CronJob = {
          type: Planificateur.JobType.NOUVELLES_OFFRES_EMPLOI,
          expression: '* * * * *'
        }
        await planificateurRedisRepository.ajouterCronJob(cron)

        // When
        await planificateurRedisRepository.supprimerLesCronJobs()

        // Then
        const crons =
          await planificateurRedisRepository.queue.getRepeatableJobs()
        expect(crons.length).to.equal(0)
      })
    })
  })

  describe('estEnCoursDeTraitement', () => {
    describe('si le redis est accessible', () => {
      it('retourne true uniquement si un job de même type existe en statut active', async () => {
        // Given
        const queue = planificateurRedisRepository.getQueue()
        await queue.pause()
        const jobType = Planificateur.JobType.ENVOYER_COMMUNICATIONS
        const jobTypeError = Planificateur.JobType.RENDEZVOUS
        const delayedJob: Planificateur.Job<JobFake> = {
          dateExecution: maintenant.plus({ minute: 10 }).toJSDate(),
          type: jobType,
          contenu: { message: 'delayed' }
        }
        const job: Planificateur.Job<JobFake> = {
          dateExecution: maintenant.toJSDate(),
          type: jobType,
          contenu: { message: 'job' }
        }
        const jobError: Planificateur.Job<JobFake> = {
          dateExecution: maintenant.toJSDate(),
          type: jobTypeError,
          contenu: { message: 'jobError' }
        }
        await planificateurRedisRepository.ajouterJob(delayedJob, 'delayedJob')
        await planificateurRedisRepository.ajouterJob(job, 'job')
        await planificateurRedisRepository.ajouterJob(jobError, 'jobError')

        const delayedJobFromQueue = await queue.getJob('delayedJob')
        const jobFromQueue = await queue.getJob('job')
        const jobErrorFromQueue = await queue.getJob('jobError')

        // Testing delayed, paused
        expect(await delayedJobFromQueue?.getState()).to.equal('delayed')
        expect(await jobFromQueue?.getState()).to.equal('paused')

        // When - Then
        expect(
          await planificateurRedisRepository.estEnCoursDeTraitement(jobType)
        ).to.equal(false)

        // Given - Testing waiting
        await queue.resume()
        expect(await delayedJobFromQueue?.getState()).to.equal('delayed')
        expect(await jobFromQueue?.getState()).to.equal('waiting')

        // When - Then
        expect(
          await planificateurRedisRepository.estEnCoursDeTraitement(jobType)
        ).to.equal(false)

        // Given - Testing active
        await queue.getNextJob()
        expect(await delayedJobFromQueue?.getState()).to.equal('delayed')
        expect(await jobFromQueue?.getState()).to.equal('active')

        // When - Then
        expect(
          await planificateurRedisRepository.estEnCoursDeTraitement(jobType)
        ).to.equal(true)

        // Given - Testing completed
        await jobFromQueue?.moveToCompleted('result', true)
        expect(await delayedJobFromQueue?.getState()).to.equal('delayed')
        expect(await jobFromQueue?.getState()).to.equal('completed')

        // When - Then
        expect(
          await planificateurRedisRepository.estEnCoursDeTraitement(jobType)
        ).to.equal(false)

        // Given - Testing failed
        await queue.getNextJob()
        await jobErrorFromQueue?.moveToFailed({ message: 'error' }, true)
        expect(await jobErrorFromQueue?.getState()).to.equal('failed')

        // When - Then
        expect(
          await planificateurRedisRepository.estEnCoursDeTraitement(
            jobTypeError
          )
        ).to.equal(false)
      })

      it('retourne false si un job de type différent existe en statut active', async () => {
        // Given
        const queue = planificateurRedisRepository.getQueue()
        await planificateurRedisRepository.ajouterJob(
          {
            dateExecution: maintenant.toJSDate(),
            type: Planificateur.JobType.NETTOYER_LES_JOBS,
            contenu: { message: 'job' }
          },
          'job'
        )
        const job = await queue.getJob('job')
        await queue.getNextJob()
        expect(await job?.getState()).to.equal('active')

        // When - Then
        expect(
          await planificateurRedisRepository.estEnCoursDeTraitement(
            Planificateur.JobType.MAJ_SEGMENTS
          )
        ).to.equal(false)
      })
    })
  })

  describe('chaineDeLotsEnCours', () => {
    const jobType = Planificateur.JobType.NETTOYER_ARCHIVES_JEUNES

    function unLot(
      contenu: Planificateur.JobNettoyerArchivesJeunes,
      type = jobType
    ): Planificateur.Job<Planificateur.JobNettoyerArchivesJeunes> {
      return { dateExecution: maintenant.toJSDate(), type, contenu }
    }

    it('détecte un lot de suite en attente', async () => {
      // Given
      await planificateurRedisRepository.ajouterJob(unLot({ apresId: '10' }))

      // When - Then
      expect(
        await planificateurRedisRepository.chaineDeLotsEnCours(jobType)
      ).to.equal(true)
    })

    it('détecte un lot de suite en cours de traitement', async () => {
      // Given
      const queue = planificateurRedisRepository.getQueue()
      await planificateurRedisRepository.ajouterJob(
        unLot({ apresId: '10' }),
        'lot'
      )
      await queue.getNextJob()
      expect(await (await queue.getJob('lot'))?.getState()).to.equal('active')

      // When - Then
      expect(
        await planificateurRedisRepository.chaineDeLotsEnCours(jobType)
      ).to.equal(true)
    })

    it("ignore le premier job d'une chaîne", async () => {
      // Given
      await planificateurRedisRepository.ajouterJob(
        unLot({ idPopulation: 'PHASE_A' })
      )

      // When - Then
      expect(
        await planificateurRedisRepository.chaineDeLotsEnCours(jobType)
      ).to.equal(false)
    })

    it('ignore les autres types de job', async () => {
      // Given
      await planificateurRedisRepository.ajouterJob(
        unLot(
          { apresId: '10' },
          Planificateur.JobType.ARCHIVER_JEUNES_MIGRATION
        )
      )

      // When - Then
      expect(
        await planificateurRedisRepository.chaineDeLotsEnCours(jobType)
      ).to.equal(false)
    })
  })

  describe('existePlusQuUnJobActifDeCeType', () => {
    describe('si le redis est accessible', () => {
      it('retourne true uniquement si + de 2 jobs de même type existent en statut active', async () => {
        // Given
        const queue = planificateurRedisRepository.getQueue()
        await queue.pause()
        const jobType = Planificateur.JobType.ENVOYER_COMMUNICATIONS
        const jobTypeError = Planificateur.JobType.RENDEZVOUS
        const delayedJob: Planificateur.Job<JobFake> = {
          dateExecution: maintenant.plus({ minute: 10 }).toJSDate(),
          type: jobType,
          contenu: { message: 'delayed' }
        }
        const job1: Planificateur.Job<JobFake> = {
          dateExecution: maintenant.toJSDate(),
          type: jobType,
          contenu: { message: 'job1' }
        }
        const job2: Planificateur.Job<JobFake> = {
          dateExecution: maintenant.toJSDate(),
          type: jobType,
          contenu: { message: 'job2' }
        }
        const jobError: Planificateur.Job<JobFake> = {
          dateExecution: maintenant.toJSDate(),
          type: jobTypeError,
          contenu: { message: 'jobError' }
        }

        await planificateurRedisRepository.ajouterJob(delayedJob, 'delayedJob')
        await planificateurRedisRepository.ajouterJob(job1, 'job1')
        await planificateurRedisRepository.ajouterJob(job2, 'job2')
        await planificateurRedisRepository.ajouterJob(jobError, 'jobError')

        const delayedJobFromQueue = await queue.getJob('delayedJob')
        const job1FromQueue = await queue.getJob('job1')
        const job2FromQueue = await queue.getJob('job2')
        const jobErrorFromQueue = await queue.getJob('jobError')

        // Testing delayed, paused
        expect(await delayedJobFromQueue?.getState()).to.equal('delayed')
        expect(await job1FromQueue?.getState()).to.equal('paused')
        expect(await job2FromQueue?.getState()).to.equal('paused')

        // When - Then
        expect(
          await planificateurRedisRepository.existePlusQuUnJobActifDeCeType(
            jobType
          )
        ).to.equal(false)

        // Given - Testing waiting
        await queue.resume()
        expect(await delayedJobFromQueue?.getState()).to.equal('delayed')
        expect(await job1FromQueue?.getState()).to.equal('waiting')
        expect(await job2FromQueue?.getState()).to.equal('waiting')

        // When - Then
        expect(
          await planificateurRedisRepository.existePlusQuUnJobActifDeCeType(
            jobType
          )
        ).to.equal(false)

        // Given - Testing active
        await queue.getNextJob()
        await queue.getNextJob()
        expect(await delayedJobFromQueue?.getState()).to.equal('delayed')
        expect(await job1FromQueue?.getState()).to.equal('active')
        expect(await job2FromQueue?.getState()).to.equal('active')

        // When - Then
        expect(
          await planificateurRedisRepository.existePlusQuUnJobActifDeCeType(
            jobType
          )
        ).to.equal(true)

        // Given - Testing completed
        await job1FromQueue?.moveToCompleted('result', true)
        await job2FromQueue?.moveToCompleted('result', true)
        expect(await delayedJobFromQueue?.getState()).to.equal('delayed')
        expect(await job1FromQueue?.getState()).to.equal('completed')
        expect(await job2FromQueue?.getState()).to.equal('completed')

        // When - Then
        expect(
          await planificateurRedisRepository.existePlusQuUnJobActifDeCeType(
            jobType
          )
        ).to.equal(false)

        // Given - Testing failed
        await queue.getNextJob()
        await jobErrorFromQueue?.moveToFailed({ message: 'error' }, true)
        expect(await jobErrorFromQueue?.getState()).to.equal('failed')

        // When - Then
        expect(
          await planificateurRedisRepository.existePlusQuUnJobActifDeCeType(
            jobTypeError
          )
        ).to.equal(false)
      })

      it('retourne false si 1 seul job du même type existe', async () => {
        // Given
        const queue = planificateurRedisRepository.getQueue()
        await planificateurRedisRepository.ajouterJob(
          {
            dateExecution: maintenant.toJSDate(),
            type: Planificateur.JobType.NETTOYER_LES_JOBS,
            contenu: { message: 'job' }
          },
          'job'
        )
        const job = await queue.getJob('job')
        await queue.getNextJob()
        expect(await job?.getState()).to.equal('active')

        // When - Then
        expect(
          await planificateurRedisRepository.existePlusQuUnJobActifDeCeType(
            Planificateur.JobType.NETTOYER_LES_JOBS
          )
        ).to.equal(false)
      })
    })
  })

  describe('compterLesJobs', () => {
    it('compte les jobs ajoutés à la queue', async () => {
      // Given
      const typeRdv = Planificateur.JobType.RENDEZVOUS
      const typeNotif = Planificateur.JobType.ENVOYER_COMMUNICATIONS

      const jobRdv: Planificateur.Job<JobFake> = {
        dateExecution: maintenant.plus({ minute: 5 }).toJSDate(),
        type: typeRdv,
        contenu: { message: 'rdv' }
      }
      const jobNotif: Planificateur.Job<JobFake> = {
        dateExecution: maintenant.plus({ minute: 10 }).toJSDate(),
        type: typeNotif,
        contenu: { message: 'notif' }
      }

      await planificateurRedisRepository.ajouterJob(jobRdv, 'rdv')
      await planificateurRedisRepository.ajouterJob(jobNotif, 'notif')

      // When
      const stats = await planificateurRedisRepository.compterLesJobs()

      // Then
      expect(stats.parStatut.delayed).to.equal(2)
      expect(stats.parStatut.waiting).to.equal(0)
      expect(stats.parStatut.active).to.equal(0)
      expect(stats.parStatut.completed).to.equal(0)
      expect(stats.parStatut.failed).to.equal(0)

      const statsRdv = stats.parTypeStatutsVivants.find(t => t.type === typeRdv)
      const statsNotif = stats.parTypeStatutsVivants.find(
        t => t.type === typeNotif
      )
      expect(statsRdv?.total).to.equal(1)
      expect(statsNotif?.total).to.equal(1)
    })

    it('retourne des compteurs à zéro quand aucun job', async () => {
      // When
      const stats = await planificateurRedisRepository.compterLesJobs()

      // Then
      expect(stats.parStatut).to.deep.equal({
        waiting: 0,
        active: 0,
        delayed: 0,
        completed: 0,
        failed: 0,
        paused: 0
      })
      expect(stats.parTypeStatutsVivants).to.deep.equal([])
    })
  })

  describe('listerJobs', () => {
    it('liste les jobs d’un statut donné', async () => {
      // Given
      const jobDifferre: Planificateur.Job<JobFake> = {
        dateExecution: maintenant.plus({ minute: 10 }).toJSDate(),
        type: Planificateur.JobType.RENDEZVOUS,
        contenu: { message: 'differe' }
      }
      await planificateurRedisRepository.ajouterJob(jobDifferre, 'differe')

      // When
      const jobs = await planificateurRedisRepository.listerJobs({
        statut: 'delayed'
      })

      // Then
      expect(jobs).to.have.length(1)
      expect(String(jobs[0].id)).to.equal('differe')
    })

    it('filtre par type de job quand jobType est fourni', async () => {
      // Given
      const jobRdv: Planificateur.Job<JobFake> = {
        dateExecution: maintenant.plus({ minute: 10 }).toJSDate(),
        type: Planificateur.JobType.RENDEZVOUS,
        contenu: { message: 'rdv' }
      }
      const jobNotif: Planificateur.Job<JobFake> = {
        dateExecution: maintenant.plus({ minute: 10 }).toJSDate(),
        type: Planificateur.JobType.ENVOYER_COMMUNICATIONS,
        contenu: { message: 'notif' }
      }
      await planificateurRedisRepository.ajouterJob(jobRdv, 'rdv')
      await planificateurRedisRepository.ajouterJob(jobNotif, 'notif')

      // When
      const jobs = await planificateurRedisRepository.listerJobs({
        statut: 'delayed',
        jobType: Planificateur.JobType.ENVOYER_COMMUNICATIONS
      })

      // Then
      expect(jobs).to.have.length(1)
      expect(String(jobs[0].id)).to.equal('notif')
    })

    it('retourne un tableau vide quand aucun job ne correspond', async () => {
      // When
      const jobs = await planificateurRedisRepository.listerJobs({
        statut: 'failed'
      })

      // Then
      expect(jobs).to.deep.equal([])
    })
  })
})
