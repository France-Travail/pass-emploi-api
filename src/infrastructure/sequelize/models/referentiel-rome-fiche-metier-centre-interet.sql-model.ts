import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table
} from 'sequelize-typescript'
import { ReferentielRomeCentreInteretSqlModel } from './referentiel-rome-centre-interet.sql-model'
import { ReferentielRomeFicheMetierSqlModel } from './referentiel-rome-fiche-metier.sql-model'

export class ReferentielRomeFicheMetierCentreInteretDto extends Model {
  @PrimaryKey
  @ForeignKey(() => ReferentielRomeFicheMetierSqlModel)
  @Column({ field: 'code_rome', type: DataType.STRING })
  codeRome: string

  @PrimaryKey
  @ForeignKey(() => ReferentielRomeCentreInteretSqlModel)
  @Column({ field: 'code_centre_interet', type: DataType.STRING })
  codeCentreInteret: string

  @Column({ field: 'principal', type: DataType.BOOLEAN })
  principal: boolean
}

@Table({
  timestamps: false,
  tableName: 'referentiel_rome_fiche_metier_centre_interet'
})
export class ReferentielRomeFicheMetierCentreInteretSqlModel extends ReferentielRomeFicheMetierCentreInteretDto {
  @BelongsTo(() => ReferentielRomeFicheMetierSqlModel)
  ficheMetier: ReferentielRomeFicheMetierSqlModel

  @BelongsTo(() => ReferentielRomeCentreInteretSqlModel)
  centreInteret: ReferentielRomeCentreInteretSqlModel
}
