import { Module } from '@nestjs/common'
import { ConfigModule } from '@nestjs/config'
import { APP_GUARD } from '@nestjs/core'
import { ActionAuthorizer } from './application/authorizers/action.authorizer'
import { CreerActionCommandHandler } from './application/commands/creer-action.command.handler'
import { MettreAJourPushTokenCommandHandler } from './application/commands/mettre-a-jour-push-token.command.handler'
import { ModifierActionCommandHandler } from './application/commands/modifier-action.command.handler'
import { SupprimerActionCommandHandler } from './application/commands/supprimer-action.command.handler'
import { NotifierRappelsActionsJobHandler } from './application/jobs/notifier-rappels-actions.job.handler'
import { GetActionQueryHandler } from './application/queries/get-action.query.handler'
import { GetActionsJeuneQueryHandler } from './application/queries/get-actions-jeune.query.handler'
import { GetJeunesDuConseillerQueryHandler } from './application/queries/get-jeunes-du-conseiller.query.handler'
import { WorkerService } from './application/worker.service'
import { DateService } from './building-blocks/date.service'
import configuration from './config/configuration'
import { ActionRepositoryToken } from './domain/action'
import { JeuneRepositoryToken } from './domain/jeune'
import { NotificationServiceToken } from './domain/notification'
import { PlanificateurRepositoryToken } from './domain/planificateur'
import { JwtService } from './infrastructure/auth/jwt.service'
import { OidcAuthGuard } from './infrastructure/auth/oidc.auth-guard'
import { FirebaseClient } from './infrastructure/clients/firebase-client'
import { ActionSqlRepository } from './infrastructure/repositories/action-sql.repository.db'
import { JeuneSqlRepository } from './infrastructure/repositories/jeune-sql.repository.db'
import { PlanificateurRedisRepository } from './infrastructure/repositories/planificateur-redis.repository'
import { ActionsController } from './infrastructure/routes/actions.controller'
import { ConseillersController } from './infrastructure/routes/conseillers.controller'
import { JeunesController } from './infrastructure/routes/jeunes.controller'
import { databaseProvider } from './infrastructure/sequelize/providers'

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      load: [configuration]
    })
  ],
  controllers: [ActionsController, JeunesController, ConseillersController],
  providers: [
    DateService,
    databaseProvider,
    // Ports du domaine -> adapters d'infrastructure
    { provide: ActionRepositoryToken, useClass: ActionSqlRepository },
    { provide: JeuneRepositoryToken, useClass: JeuneSqlRepository },
    { provide: NotificationServiceToken, useClass: FirebaseClient },
    {
      provide: PlanificateurRepositoryToken,
      useClass: PlanificateurRedisRepository
    },
    // Auth
    JwtService,
    { provide: APP_GUARD, useClass: OidcAuthGuard },
    // Application
    ActionAuthorizer,
    CreerActionCommandHandler,
    ModifierActionCommandHandler,
    SupprimerActionCommandHandler,
    MettreAJourPushTokenCommandHandler,
    GetActionQueryHandler,
    GetActionsJeuneQueryHandler,
    GetJeunesDuConseillerQueryHandler,
    NotifierRappelsActionsJobHandler,
    WorkerService
  ]
})
export class AppModule {}
