import {
  Column,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table
} from 'sequelize-typescript'
import { ConseillerSqlModel } from './conseiller.sql-model'

@Table({ timestamps: false, tableName: 'jeune' })
export class JeuneSqlModel extends Model {
  @PrimaryKey
  @Column({ field: 'id', type: DataType.STRING })
  id: string

  @Column({ field: 'prenom', type: DataType.STRING })
  prenom: string

  @Column({ field: 'nom', type: DataType.STRING })
  nom: string

  @ForeignKey(() => ConseillerSqlModel)
  @Column({ field: 'id_conseiller', type: DataType.STRING })
  idConseiller: string

  @Column({ field: 'push_notification_token', type: DataType.STRING })
  pushNotificationToken: string | null

  @Column({ field: 'date_derniere_actualisation_token', type: DataType.DATE })
  dateDerniereActualisationToken: Date | null
}
