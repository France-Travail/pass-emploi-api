import {
  Column,
  DataType,
  Model,
  PrimaryKey,
  Table
} from 'sequelize-typescript'

@Table({ timestamps: false, tableName: 'conseiller' })
export class ConseillerSqlModel extends Model {
  @PrimaryKey
  @Column({ field: 'id', type: DataType.STRING })
  id: string

  @Column({ field: 'prenom', type: DataType.STRING })
  prenom: string

  @Column({ field: 'nom', type: DataType.STRING })
  nom: string
}
