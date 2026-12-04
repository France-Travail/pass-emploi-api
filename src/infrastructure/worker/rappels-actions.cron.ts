import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { NotifierRappelsActionsJobHandler } from '../../application/jobs/notifier-rappels-actions.job.handler'

// Tous les jours à 8h (heure de Paris). Surcharge possible pour une démo,
// ex. CRON_RAPPELS_ACTIONS="*/10 * * * * *" pour toutes les 10 secondes.
const CRON_RAPPELS_ACTIONS = process.env.CRON_RAPPELS_ACTIONS ?? '0 8 * * *'

@Injectable()
export class RappelsActionsCron {
  private readonly logger = new Logger('RappelsActionsCron')

  constructor(private readonly jobHandler: NotifierRappelsActionsJobHandler) {}

  @Cron(CRON_RAPPELS_ACTIONS, {
    name: 'rappels-actions',
    timeZone: 'Europe/Paris'
  })
  async executer(): Promise<void> {
    try {
      await this.jobHandler.handle()
    } catch (e) {
      this.logger.error(
        "Job des rappels d'actions en échec",
        e instanceof Error ? e.stack : String(e)
      )
    }
  }
}
