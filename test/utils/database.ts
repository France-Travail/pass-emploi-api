import { Sequelize } from 'sequelize-typescript'
import { creerSequelize } from '../../src/infrastructure/sequelize/providers'

// Base de test (docker compose minitestdb), migrée par `yarn test:db`.
// À appeler dans un describe : connexion propre à ce bloc, tables vidées avant chaque test.
export function getDatabase(): Sequelize {
  const sequelize = creerSequelize(process.env.DATABASE_URL!)
  beforeEach(() =>
    sequelize.query('TRUNCATE TABLE action, jeune, conseiller CASCADE')
  )
  after(() => sequelize.close())
  return sequelize
}
