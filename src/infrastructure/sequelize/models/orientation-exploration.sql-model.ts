import {
  Column,
  DataType,
  ForeignKey,
  HasMany,
  Model,
  PrimaryKey,
  Table
} from 'sequelize-typescript'
import { JeuneInviteSqlModel } from './jeune-invite.sql-model'
import { JeuneSqlModel } from './jeune.sql-model'
import { OrientationPropositionSqlModel } from './orientation-proposition.sql-model'

export class OrientationExplorationDto extends Model {
  @PrimaryKey
  @Column({ field: 'id', type: DataType.UUID })
  id: string

  @ForeignKey(() => JeuneSqlModel)
  @Column({ field: 'id_jeune', type: DataType.STRING })
  idJeune: string | null

  @ForeignKey(() => JeuneInviteSqlModel)
  @Column({ field: 'id_invite', type: DataType.STRING })
  idInvite: string | null

  @Column({ field: 'structure', type: DataType.STRING })
  structure: string

  @Column({ field: 'dispositif', type: DataType.STRING })
  dispositif: string | null

  @Column({ field: 'version_algo', type: DataType.STRING })
  versionAlgo: string

  @Column({ field: 'graine', type: DataType.INTEGER })
  graine: number

  @Column({ field: 'nb_candidates', type: DataType.INTEGER })
  nbCandidates: number

  @Column({ field: 'entrees', type: DataType.JSONB })
  entrees: { codesCentreInteret: string[] }

  @Column({ field: 'resultat', type: DataType.JSONB })
  resultat: object | null

  @Column({ field: 'date_creation', type: DataType.DATE })
  dateCreation: Date

  @Column({ field: 'date_resultat', type: DataType.DATE })
  dateResultat: Date | null
}

@Table({ timestamps: false, tableName: 'orientation_exploration' })
export class OrientationExplorationSqlModel extends OrientationExplorationDto {
  @HasMany(() => OrientationPropositionSqlModel)
  propositions: OrientationPropositionSqlModel[]
}
