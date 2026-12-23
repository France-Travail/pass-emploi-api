import { Inject, Injectable } from '@nestjs/common'
import { DateTime } from 'luxon'
import { Op } from 'sequelize'
import { Sequelize } from 'sequelize-typescript'
import { Exploration } from '../../../domain/orientation/exploration'
import { estInvite, Profil } from '../../../domain/profil'
import { OrientationExplorationSqlModel } from '../../sequelize/models/orientation-exploration.sql-model'
import { OrientationPropositionSqlModel } from '../../sequelize/models/orientation-proposition.sql-model'
import { SequelizeInjectionToken } from '../../sequelize/providers'

@Injectable()
export class ExplorationSqlRepository implements Exploration.Repository {
  constructor(
    @Inject(SequelizeInjectionToken) private readonly sequelize: Sequelize
  ) {}

  async save(exploration: Exploration): Promise<void> {
    const jeuneEstInvite = estInvite(exploration.profil.structure)

    await OrientationExplorationSqlModel.create({
      id: exploration.id,
      idJeune: jeuneEstInvite ? null : exploration.idJeune,
      idInvite: jeuneEstInvite ? exploration.idJeune : null,
      structure: exploration.profil.structure,
      dispositif: exploration.profil.dispositif,
      versionAlgo: exploration.versionAlgo,
      nbCandidates: exploration.nbCandidates,
      entrees: exploration.entrees,
      dateCreation: exploration.dateCreation.toJSDate()
    })

    await OrientationPropositionSqlModel.bulkCreate(
      exploration.propositions.map(proposition => ({
        id: proposition.id,
        idExploration: exploration.id,
        ordre: proposition.ordre,
        codeRome: proposition.codeRome,
        dateMajFiche: proposition.dateMajFiche.toJSDate(),
        raisons: proposition.raisons,
        decision: proposition.decision ?? null,
        dateDecision: proposition.dateDecision?.toJSDate() ?? null
      }))
    )
  }

  async recupererDuJeune(
    idExploration: string,
    idJeune: string
  ): Promise<Exploration | undefined> {
    const explorationSql = await OrientationExplorationSqlModel.findOne({
      where: {
        id: idExploration,
        [Op.or]: [{ idJeune }, { idInvite: idJeune }]
      },
      include: [OrientationPropositionSqlModel],
      order: [
        [
          { model: OrientationPropositionSqlModel, as: 'propositions' },
          'ordre',
          'ASC'
        ]
      ]
    })
    if (!explorationSql) return undefined

    return toExploration(explorationSql, idJeune)
  }

  async sauvegarderDecision(
    proposition: Exploration.Proposition
  ): Promise<void> {
    await OrientationPropositionSqlModel.update(
      {
        decision: proposition.decision ?? null,
        dateDecision: proposition.dateDecision?.toJSDate() ?? null
      },
      { where: { id: proposition.id } }
    )
  }

  async sauvegarderResultat(exploration: Exploration): Promise<boolean> {
    const { resultat } = exploration
    if (!resultat) return false

    return this.sequelize.transaction(async () => {
      const [nbExplorationsModifiees] =
        await OrientationExplorationSqlModel.update(
          {
            resultat: { idsPropositions: resultat.idsPropositions },
            dateResultat: resultat.date.toJSDate()
          },
          { where: { id: exploration.id, dateResultat: null } }
        )
      if (nbExplorationsModifiees === 0) return false

      await OrientationPropositionSqlModel.update(
        { dateFavori: resultat.date.toJSDate() },
        {
          where: {
            idExploration: exploration.id,
            id: resultat.idsPropositions
          }
        }
      )
      return true
    })
  }

  async rattacherAuJeune(idInvite: string, idJeune: string): Promise<void> {
    await OrientationExplorationSqlModel.update(
      { idJeune },
      { where: { idInvite } }
    )
  }
}

interface ResultatSql {
  idsPropositions: string[]
}

function toExploration(
  explorationSql: OrientationExplorationSqlModel & {
    propositions: OrientationPropositionSqlModel[]
  },
  idJeune: string
): Exploration {
  return {
    id: explorationSql.id,
    idJeune,
    profil: {
      structure: explorationSql.structure as Profil.Structure,
      dispositif: explorationSql.dispositif as Profil.Dispositif | null
    },
    versionAlgo: explorationSql.versionAlgo,
    nbCandidates: explorationSql.nbCandidates,
    entrees: explorationSql.entrees,
    dateCreation: DateTime.fromJSDate(explorationSql.dateCreation),
    propositions: explorationSql.propositions.map(toProposition),
    ...(explorationSql.resultat && explorationSql.dateResultat
      ? {
          resultat: {
            idsPropositions: (explorationSql.resultat as ResultatSql)
              .idsPropositions,
            date: DateTime.fromJSDate(explorationSql.dateResultat)
          }
        }
      : {})
  }
}

export function toProposition(
  propositionSql: OrientationPropositionSqlModel
): Exploration.Proposition {
  return {
    id: propositionSql.id,
    ordre: propositionSql.ordre,
    codeRome: propositionSql.codeRome,
    dateMajFiche: DateTime.fromJSDate(propositionSql.dateMajFiche),
    raisons: propositionSql.raisons,
    ...(propositionSql.decision && propositionSql.dateDecision
      ? {
          decision: propositionSql.decision as Exploration.Decision,
          dateDecision: DateTime.fromJSDate(propositionSql.dateDecision)
        }
      : {}),
    ...(propositionSql.dateFavori
      ? { dateFavori: DateTime.fromJSDate(propositionSql.dateFavori) }
      : {})
  }
}
