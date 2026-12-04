import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import * as Bull from 'bull'
import { Configuration } from '../../config/configuration'
import { Planificateur } from '../../domain/planificateur'

const NOM_QUEUE = 'JobQueue'
const CRON_TIMEZONE = 'Europe/Paris'

// File Bull sur Redis : le cron y dépose un job, le process worker le consomme.
// Plusieurs workers peuvent écouter la même file : chaque job n'est traité qu'une fois.
@Injectable()
export class PlanificateurRedisRepository
  implements Planificateur.Repository, OnModuleDestroy
{
  private readonly logger = new Logger('PlanificateurRedisRepository')
  readonly queue: Bull.Queue<Planificateur.Job>

  constructor(configService: ConfigService<Configuration, true>) {
    this.queue = new Bull(
      NOM_QUEUE,
      configService.get('redisUrl', { infer: true }),
      {
        defaultJobOptions: {
          removeOnComplete: 1000,
          removeOnFail: 1000
        }
      }
    )
  }

  async ajouterCronJob(cronJob: Planificateur.CronJob): Promise<void> {
    // Un ancien cron du même type (autre expression) serait sinon toujours actif.
    for (const existant of await this.queue.getRepeatableJobs()) {
      if (
        existant.id === cronJob.type &&
        existant.cron !== cronJob.expression
      ) {
        await this.queue.removeRepeatableByKey(existant.key)
      }
    }
    await this.queue.add(
      { type: cronJob.type },
      {
        jobId: cronJob.type,
        repeat: { cron: cronJob.expression, tz: CRON_TIMEZONE }
      }
    )
    this.logger.log(`Cron ${cronJob.type} planifié : ${cronJob.expression}`)
  }

  subscribe(handler: Planificateur.Handler): void {
    this.queue.process(async job => handler(job.data))
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close()
  }
}
