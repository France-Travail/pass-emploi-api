import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { ScheduleModule } from '@nestjs/schedule'
import { ActionAuthorizer } from './application/authorizers/action.authorizer'
import { CreerActionCommandHandler } from './application/commands/creer-action.command.handler'
import { ModifierActionCommandHandler } from './application/commands/modifier-action.command.handler'
import { SupprimerActionCommandHandler } from './application/commands/supprimer-action.command.handler'
import { NotifierRappelsActionsJobHandler } from './application/jobs/notifier-rappels-actions.job.handler'
import { GetActionQueryHandler } from './application/queries/get-action.query.handler'
import { GetActionsJeuneQueryHandler } from './application/queries/get-actions-jeune.query.handler'
import { DateService } from './building-blocks/date.service'
import { ActionRepositoryToken } from './domain/action'
import { ConseillerRepositoryToken } from './domain/conseiller'
import { JeuneRepositoryToken } from './domain/jeune'
import { NotificationServiceToken } from './domain/notification'
import { AuthentificationGuard } from './infrastructure/auth/authentification.guard'
import { LogNotificationService } from './infrastructure/notifications/log-notification.service'
import {
  actionsDeDemo,
  conseillersDeDemo,
  jeunesDeDemo
} from './infrastructure/repositories/donnees-de-demo'
import {
  ActionMemoryRepository,
  ConseillerMemoryRepository,
  JeuneMemoryRepository
} from './infrastructure/repositories/memory.repositories'
import { ActionsController } from './infrastructure/routes/actions.controller'
import { RappelsActionsCron } from './infrastructure/worker/rappels-actions.cron'

@Module({
  imports: [ScheduleModule.forRoot()],
  controllers: [ActionsController],
  providers: [
    DateService,
    // Ports du domaine -> adapters d'infrastructure
    {
      provide: ConseillerRepositoryToken,
      useFactory: () => new ConseillerMemoryRepository(conseillersDeDemo)
    },
    {
      provide: JeuneRepositoryToken,
      useFactory: () => new JeuneMemoryRepository(jeunesDeDemo)
    },
    {
      provide: ActionRepositoryToken,
      useFactory: (dateService: DateService) =>
        new ActionMemoryRepository(actionsDeDemo(dateService.now())),
      inject: [DateService]
    },
    { provide: NotificationServiceToken, useClass: LogNotificationService },
    { provide: APP_GUARD, useClass: AuthentificationGuard },
    // Application
    ActionAuthorizer,
    CreerActionCommandHandler,
    ModifierActionCommandHandler,
    SupprimerActionCommandHandler,
    GetActionQueryHandler,
    GetActionsJeuneQueryHandler,
    NotifierRappelsActionsJobHandler,
    // Worker
    RappelsActionsCron
  ]
})
export class AppModule {}
