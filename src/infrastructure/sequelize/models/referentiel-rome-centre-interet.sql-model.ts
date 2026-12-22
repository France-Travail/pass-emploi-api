import {
  Column,
  DataType,
  HasMany,
  Model,
  PrimaryKey,
  Table
} from 'sequelize-typescript'
import { ReferentielRomeFicheMetierCentreInteretSqlModel } from './referentiel-rome-fiche-metier-centre-interet.sql-model'

export class ReferentielRomeCentreInteretDto extends Model {
  @PrimaryKey
  @Column({ field: 'code', type: DataType.STRING })
  code: string

  @Column({ field: 'libelle', type: DataType.STRING })
  libelle: string

  @Column({ field: 'date_maj', type: DataType.DATE })
  dateMaj: Date
}

@Table({ timestamps: false, tableName: 'referentiel_rome_centre_interet' })
export class ReferentielRomeCentreInteretSqlModel extends ReferentielRomeCentreInteretDto {
  @HasMany(() => ReferentielRomeFicheMetierCentreInteretSqlModel)
  liensFichesMetier: ReferentielRomeFicheMetierCentreInteretSqlModel[]
}
