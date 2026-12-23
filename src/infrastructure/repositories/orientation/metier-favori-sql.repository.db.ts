import { Injectable } from '@nestjs/common'
import { Op } from 'sequelize'
import { Exploration } from '../../../domain/orientation/exploration'
import { MetierFavori } from '../../../domain/orientation/metier-favori'
import { OrientationExplorationSqlModel } from '../../sequelize/models/orientation-exploration.sql-model'
import { OrientationPropositionSqlModel } from '../../sequelize/models/orientation-proposition.sql-model'
import { toProposition } from './exploration-sql.repository.db'

@Injectable()
export class MetierFavoriSqlRepository implements MetierFavori.Repository {
  async recupererDuJeune(idJeune: string): Promise<Exploration.Proposition[]> {
    const idExploration = await recupererIdDerniereExplorationTerminee(idJeune)
    if (!idExploration) return []

    const propositionsSql = await OrientationPropositionSqlModel.findAll({
      where: { idExploration, dateFavori: { [Op.ne]: null } },
      order: [['ordre', 'ASC']]
    })
    return propositionsSql.map(toProposition)
  }

  async retirer(idJeune: string, codeRome: string): Promise<void> {
    const idExploration = await recupererIdDerniereExplorationTerminee(idJeune)
    if (!idExploration) return

    await OrientationPropositionSqlModel.update(
      { dateFavori: null },
      { where: { idExploration, codeRome } }
    )
  }
}

async function recupererIdDerniereExplorationTerminee(
  idJeune: string
): Promise<string | undefined> {
  const explorationSql = await OrientationExplorationSqlModel.findOne({
    attributes: ['id'],
    where: {
      [Op.or]: [{ idJeune }, { idInvite: idJeune }],
      dateResultat: { [Op.ne]: null }
    },
    order: [
      ['dateResultat', 'DESC'],
      ['dateCreation', 'DESC']
    ]
  })
  return explorationSql?.id
}
