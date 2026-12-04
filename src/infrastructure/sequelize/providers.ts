import { Logger, Provider } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Sequelize } from 'sequelize-typescript'
import { Configuration } from '../../config/configuration'
import { sqlModels } from './models'

export const SequelizeInjectionToken = 'SEQUELIZE'

export function creerSequelize(databaseUrl: string): Sequelize {
  const sequelize = new Sequelize(databaseUrl, {
    dialect: 'postgres',
    logging: false
  })
  sequelize.addModels(sqlModels)
  return sequelize
}

export const databaseProvider: Provider = {
  provide: SequelizeInjectionToken,
  inject: [ConfigService],
  useFactory: async (
    configService: ConfigService<Configuration, true>
  ): Promise<Sequelize> => {
    const sequelize = creerSequelize(
      configService.get('databaseUrl', { infer: true })
    )
    // Échoue au démarrage plutôt qu'à la première requête si la base est injoignable.
    await sequelize.authenticate()
    new Logger('Sequelize').log('Connexion à PostgreSQL OK')
    return sequelize
  }
}
