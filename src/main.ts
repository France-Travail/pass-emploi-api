import 'reflect-metadata'
import { INestApplication, ValidationPipe } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'
import { WorkerService } from './application/worker.service'
import { Configuration } from './config/configuration'

export function configurerWeb(app: INestApplication): INestApplication {
  // whitelist : les champs non déclarés dans les payloads sont refusés.
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })
  )
  app.enableShutdownHooks()
  return app
}

// Comme l'API réelle, un même build tourne en process web (IS_WEB) et/ou worker (IS_WORKER).
async function bootstrap(): Promise<void> {
  const app = configurerWeb(await NestFactory.create(AppModule))
  const config = app.get<ConfigService<Configuration, true>>(ConfigService)

  if (config.get('isWeb', { infer: true })) {
    await app.listen(config.get('port', { infer: true }))
  }
  if (config.get('isWorker', { infer: true })) {
    await app.get(WorkerService).demarrer()
  }
}

if (require.main === module) {
  bootstrap()
}
