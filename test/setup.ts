import { Logger } from '@nestjs/common'
import { ISSUER_TEST } from './utils/oidc'

// Les handlers loguent via le Logger Nest : silence pendant les tests.
Logger.overrideLogger(false)

// Posées avant ConfigModule : dotenv ne remplace pas une variable déjà définie,
// un .env local ne peut donc pas faire pointer les tests vers une vraie base.
process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ?? 'postgresql://test:test@localhost:56442/test'
process.env.REDIS_URL = process.env.REDIS_URL_TEST ?? 'redis://localhost:6799'
process.env.OIDC_ISSUER_URL = ISSUER_TEST
process.env.FIREBASE_SECRET_KEY = '{}'
