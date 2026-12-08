import { Inject, Injectable } from '@nestjs/common'
import { Sequelize } from 'sequelize-typescript'
import { Jeune } from '../../domain/jeune'
import { JeuneSqlModel } from '../sequelize/models/jeune.sql-model'
import { SequelizeInjectionToken } from '../sequelize/providers'
import { versDateTime } from './dates'

@Injectable()
export class JeuneSqlRepository implements Jeune.Repository {
  constructor(
    @Inject(SequelizeInjectionToken) private readonly _sequelize: Sequelize
  ) {}

  async get(id: string): Promise<Jeune | undefined> {
    const sqlModel = await JeuneSqlModel.findByPk(id)
    return sqlModel ? versJeune(sqlModel) : undefined
  }

  async findAllByConseiller(idConseiller: string): Promise<Jeune[]> {
    const sqlModels = await JeuneSqlModel.findAll({
      where: { idConseiller },
      order: [
        ['nom', 'ASC'],
        ['prenom', 'ASC']
      ]
    })
    return sqlModels.map(versJeune)
  }

  async save(jeune: Jeune): Promise<void> {
    await JeuneSqlModel.upsert({
      id: jeune.id,
      prenom: jeune.prenom,
      nom: jeune.nom,
      idConseiller: jeune.idConseiller,
      pushNotificationToken: jeune.pushNotificationToken ?? null,
      dateDerniereActualisationToken:
        jeune.dateDerniereActualisationToken?.toJSDate() ?? null
    })
  }
}

function versJeune(sqlModel: JeuneSqlModel): Jeune {
  return {
    id: sqlModel.id,
    prenom: sqlModel.prenom,
    nom: sqlModel.nom,
    idConseiller: sqlModel.idConseiller,
    pushNotificationToken: sqlModel.pushNotificationToken ?? undefined,
    dateDerniereActualisationToken: sqlModel.dateDerniereActualisationToken
      ? versDateTime(sqlModel.dateDerniereActualisationToken)
      : undefined
  }
}
