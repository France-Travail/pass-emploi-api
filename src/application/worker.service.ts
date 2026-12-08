import { Inject, Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Configuration } from '../config/configuration'
import {
  Planificateur,
  PlanificateurRepositoryToken
} from '../domain/planificateur'
import { NotifierRappelsActionsJobHandler } from './jobs/notifier-rappels-actions.job.handler'

@Injectable()
export class WorkerService {
  private readonly logger = new Logger('WorkerService')

  constructor(
    @Inject(PlanificateurRepositoryToken)
    private readonly planificateurRepository: Planificateur.Repository,
    private readonly notifierRappelsActionsJobHandler: NotifierRappelsActionsJobHandler,
    private readonly configService: ConfigService<Configuration, true>
  ) {}

  async demarrer(): Promise<void> {
    await this.planificateurRepository.ajouterCronJob({
      type: Planificateur.JobType.RAPPELS_ACTIONS,
      expression: this.configService.get('rappelsActions.cron', {
        infer: true
      })
    })
    this.planificateurRepository.subscribe(job => this.traiter(job))
    this.logger.log('Worker démarré')
  }

  async traiter(job: Planificateur.Job): Promise<void> {
    this.logger.log(`Job ${job.type} démarré`)
    switch (job.type) {
      case Planificateur.JobType.RAPPELS_ACTIONS:
        await this.notifierRappelsActionsJobHandler.handle()
        break
      default:
        throw new Error(`Aucun handler pour le job ${job.type}`)
    }
  }
}
