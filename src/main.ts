import 'reflect-metadata'
import { INestApplication, ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { AppModule } from './app.module'

export function configurer(app: INestApplication): INestApplication {
  // whitelist : les champs non déclarés dans les payloads sont refusés.
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })
  )
  return app
}

async function bootstrap(): Promise<void> {
  const app = configurer(await NestFactory.create(AppModule))
  await app.listen(process.env.PORT ?? 3000)
}

if (require.main === module) {
  bootstrap()
}
