import { Context } from './building-blocks/context'
import { ContextInterceptor } from './infrastructure/middlewares/context.interceptor'
import { initializeAPMAgent } from './infrastructure/monitoring/apm.init'

initializeAPMAgent()

import * as compression from 'compression'
import {
  BadRequestException,
  ValidationError,
  ValidationPipe
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { NestExpressApplication } from '@nestjs/platform-express'
import helmet from 'helmet'
import { Logger } from 'nestjs-pino'
import { AppModule } from './app.module'
import { TaskService } from './application/task.service'
import { WorkerService } from './application/worker.service.db'
import { TIMEOUT_REQUETE_HTTP_MS } from './config/configuration'
import { useSwagger } from './infrastructure/middlewares/swagger.middleware'
import { aplatirErreursDeValidation } from './utils/logger.helpers'
import { rootLogger } from './utils/root-logger'

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: true,
    logger: ['error', 'warn']
  })
  const appConfig = app.get<ConfigService>(ConfigService)
  const port = appConfig.get('port')
  const isWorker = appConfig.get('isWorker')
  const isWeb = appConfig.get('isWeb')
  const task = appConfig.get('task')
  const logger = app.get(Logger)
  const context = app.get(Context)
  app.useLogger(logger)

  const version = appConfig.get('version')
  logger.log(`L'application du CEJ va démarrer avec la version : ${version}`)

  // revoir les vars d'env, la manière d'execution est très chelou
  if (isWeb) {
    app.use(compression())
    useSwagger(appConfig, app)
    app.use(helmet())
    // Retry-After n'est pas un header lisible par défaut en cross-origin (gestion des 429 coté clients)
    app.enableCors({ exposedHeaders: ['Retry-After'] })
    app.useGlobalInterceptors(new ContextInterceptor(context))
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        enableDebugMessages: true,
        exceptionFactory: (
          validationErrors: ValidationError[] = []
        ): unknown => {
          rootLogger.warn(
            {
              context: 'ValidationPipe',
              event: { action: 'validation_failed', outcome: 'failure' }
            },
            JSON.stringify(aplatirErreursDeValidation(validationErrors))
          )
          return new BadRequestException(validationErrors)
        }
      })
    )
    app.disable('x-powered-by')
    await app.listen(port).then(server => {
      server.setTimeout(TIMEOUT_REQUETE_HTTP_MS)
    })
  }
  app.flushLogs()

  if (isWorker) {
    logger.log('mode worker activated')
    const worker = app.get(WorkerService)
    worker.subscribe()
  }

  if (task?.name) {
    await app.get(TaskService).handle(task.name, task.date)
    await app.close()
    process.exit(0)
  }
}

void bootstrap()
