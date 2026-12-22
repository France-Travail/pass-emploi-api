import { Inject, Injectable } from '@nestjs/common'
import { DateTime } from 'luxon'
import { QueryTypes, Sequelize } from 'sequelize'
import { ReferentielRome } from '../../../domain/orientation/referentiel-rome'
import { ReferentielRomeFicheMetierSqlModel } from '../../sequelize/models/referentiel-rome-fiche-metier.sql-model'
import { SequelizeInjectionToken } from '../../sequelize/providers'

interface FicheCandidateRow {
  code_rome: string
  date_maj: Date
  codes_centre_interet: string[]
}

@Injectable()
export class ReferentielRomeSqlRepository
  implements ReferentielRome.Repository
{
  constructor(
    @Inject(SequelizeInjectionToken) private readonly sequelize: Sequelize
  ) {}

  async trouverFichesActivesLiees(
    codesCentreInteret: string[]
  ): Promise<ReferentielRome.FicheCandidate[]> {
    if (!codesCentreInteret.length) return []

    const rows = await this.sequelize.query<FicheCandidateRow>(
      `
        SELECT fiche.code_rome,
               fiche.date_maj,
               array_agg(lien.code_centre_interet::text
                         ORDER BY lien.code_centre_interet) AS codes_centre_interet
        FROM referentiel_rome_fiche_metier fiche
          JOIN referentiel_rome_fiche_metier_centre_interet lien
            ON lien.code_rome = fiche.code_rome
        WHERE fiche.active
          AND lien.code_centre_interet IN (:codesCentreInteret)
        GROUP BY fiche.code_rome, fiche.date_maj
      `,
      {
        replacements: { codesCentreInteret },
        type: QueryTypes.SELECT
      }
    )
    return rows.map(row => ({
      codeRome: row.code_rome,
      dateMaj: DateTime.fromJSDate(row.date_maj),
      codesCentreInteret: row.codes_centre_interet
    }))
  }

  async recupererFiches(
    codesRome: string[]
  ): Promise<ReferentielRome.FicheMetier[]> {
    if (!codesRome.length) return []

    const fichesSql = await ReferentielRomeFicheMetierSqlModel.findAll({
      where: { codeRome: codesRome }
    })
    return fichesSql.map(ficheSql => ({
      codeRome: ficheSql.codeRome,
      libelle: ficheSql.libelle,
      definition: ficheSql.definition,
      accesEmploi: ficheSql.accesEmploi,
      contextesTravail: ficheSql.contextesTravail
    }))
  }
}
