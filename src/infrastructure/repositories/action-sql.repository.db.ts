import { Inject, Injectable } from '@nestjs/common'
import { DateTime } from 'luxon'
import { Op } from 'sequelize'
import { Sequelize } from 'sequelize-typescript'
import { Action } from '../../domain/action'
import { ActionSqlModel } from '../sequelize/models/action.sql-model'
import { SequelizeInjectionToken } from '../sequelize/providers'
import { versDateTime } from './dates'

@Injectable()
export class ActionSqlRepository implements Action.Repository {
  // Injecté pour garantir que la connexion et les modèles sont prêts avant usage.
  constructor(
    @Inject(SequelizeInjectionToken) private readonly _sequelize: Sequelize
  ) {}

  async get(id: string): Promise<Action | undefined> {
    const sqlModel = await ActionSqlModel.findByPk(id)
    return sqlModel ? versAction(sqlModel) : undefined
  }

  async findAllByJeune(idJeune: string): Promise<Action[]> {
    const sqlModels = await ActionSqlModel.findAll({
      where: { idJeune },
      order: [
        ['dateEcheance', 'ASC'],
        ['dateCreation', 'ASC']
      ]
    })
    return sqlModels.map(versAction)
  }

  async findAllOuvertesAvecEcheanceEntre(
    debut: DateTime,
    fin: DateTime
  ): Promise<Action[]> {
    // Filtre identique au WHERE de l'index partiel action_a_rappeler_idx.
    const sqlModels = await ActionSqlModel.findAll({
      where: {
        statut: { [Op.in]: [...Action.STATUTS_OUVERTS] },
        dateEcheance: { [Op.between]: [debut.toJSDate(), fin.toJSDate()] }
      }
    })
    return sqlModels.map(versAction)
  }

  async save(action: Action): Promise<void> {
    await ActionSqlModel.upsert({
      id: action.id,
      idJeune: action.idJeune,
      contenu: action.contenu,
      description: action.description ?? null,
      statut: action.statut,
      dateCreation: action.dateCreation.toJSDate(),
      dateEcheance: action.dateEcheance.toJSDate(),
      dateFinReelle: action.dateFinReelle?.toJSDate() ?? null,
      idCreateur: action.createur.id,
      typeCreateur: action.createur.type
    })
  }

  async delete(id: string): Promise<void> {
    await ActionSqlModel.destroy({ where: { id } })
  }
}

function versAction(sqlModel: ActionSqlModel): Action {
  return {
    id: sqlModel.id,
    idJeune: sqlModel.idJeune,
    contenu: sqlModel.contenu,
    description: sqlModel.description ?? undefined,
    statut: sqlModel.statut,
    dateCreation: versDateTime(sqlModel.dateCreation),
    dateEcheance: versDateTime(sqlModel.dateEcheance),
    dateFinReelle: sqlModel.dateFinReelle
      ? versDateTime(sqlModel.dateFinReelle)
      : undefined,
    createur: { id: sqlModel.idCreateur, type: sqlModel.typeCreateur }
  }
}
