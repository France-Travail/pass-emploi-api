import {
  Column,
  DataType,
  HasMany,
  Model,
  PrimaryKey,
  Table
} from 'sequelize-typescript'
import { ReferentielRomeFicheMetierCentreInteretSqlModel } from './referentiel-rome-fiche-metier-centre-interet.sql-model'

export interface ContexteTravailRome {
  categorie: string
  libelle: string
}

export class ReferentielRomeFicheMetierDto extends Model {
  @PrimaryKey
  @Column({ field: 'code_rome', type: DataType.STRING })
  codeRome: string

  @Column({ field: 'libelle', type: DataType.STRING })
  libelle: string

  @Column({ field: 'definition', type: DataType.TEXT })
  definition: string | null

  @Column({ field: 'acces_emploi', type: DataType.TEXT })
  accesEmploi: string | null

  @Column({ field: 'riasec_majeur', type: DataType.STRING })
  riasecMajeur: string | null

  @Column({ field: 'contextes_travail', type: DataType.JSONB })
  contextesTravail: ContexteTravailRome[]

  @Column({ field: 'obsolete', type: DataType.BOOLEAN })
  obsolete: boolean

  @Column({ field: 'active', type: DataType.BOOLEAN })
  active: boolean

  @Column({ field: 'date_maj', type: DataType.DATE })
  dateMaj: Date
}

@Table({ timestamps: false, tableName: 'referentiel_rome_fiche_metier' })
export class ReferentielRomeFicheMetierSqlModel extends ReferentielRomeFicheMetierDto {
  @HasMany(() => ReferentielRomeFicheMetierCentreInteretSqlModel)
  centresInteret: ReferentielRomeFicheMetierCentreInteretSqlModel[]
}
