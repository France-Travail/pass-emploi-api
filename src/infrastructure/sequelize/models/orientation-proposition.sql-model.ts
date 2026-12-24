import {
  BelongsTo,
  Column,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table
} from 'sequelize-typescript'
import { OrientationExplorationSqlModel } from './orientation-exploration.sql-model'
import { ReferentielRomeFicheMetierSqlModel } from './referentiel-rome-fiche-metier.sql-model'

export class OrientationPropositionDto extends Model {
  @PrimaryKey
  @Column({ field: 'id', type: DataType.UUID })
  id: string

  @ForeignKey(() => OrientationExplorationSqlModel)
  @Column({ field: 'id_exploration', type: DataType.UUID })
  idExploration: string

  @Column({ field: 'ordre', type: DataType.INTEGER })
  ordre: number

  @ForeignKey(() => ReferentielRomeFicheMetierSqlModel)
  @Column({ field: 'code_rome', type: DataType.STRING })
  codeRome: string

  @Column({ field: 'date_maj_fiche', type: DataType.DATE })
  dateMajFiche: Date

  @Column({ field: 'raisons', type: DataType.JSONB })
  raisons: string[]

  @Column({ field: 'decision', type: DataType.STRING })
  decision: string | null

  @Column({ field: 'date_decision', type: DataType.DATE })
  dateDecision: Date | null

  @Column({ field: 'date_favori', type: DataType.DATE })
  dateFavori: Date | null
}

@Table({ timestamps: false, tableName: 'orientation_proposition' })
export class OrientationPropositionSqlModel extends OrientationPropositionDto {
  @BelongsTo(() => OrientationExplorationSqlModel)
  exploration: OrientationExplorationSqlModel
}
