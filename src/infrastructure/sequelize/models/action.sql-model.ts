import {
  Column,
  DataType,
  ForeignKey,
  Model,
  PrimaryKey,
  Table
} from 'sequelize-typescript'
import { Action } from '../../../domain/action'
import { Utilisateur } from '../../../domain/utilisateur'
import { JeuneSqlModel } from './jeune.sql-model'

@Table({ timestamps: false, tableName: 'action' })
export class ActionSqlModel extends Model {
  @PrimaryKey
  @Column({ field: 'id', type: DataType.UUID })
  id: string

  @ForeignKey(() => JeuneSqlModel)
  @Column({ field: 'id_jeune', type: DataType.STRING })
  idJeune: string

  @Column({ field: 'contenu', type: DataType.STRING(1024) })
  contenu: string

  @Column({ field: 'description', type: DataType.STRING(2048) })
  description: string | null

  @Column({ field: 'statut', type: DataType.STRING })
  statut: Action.Statut

  @Column({ field: 'date_creation', type: DataType.DATE })
  dateCreation: Date

  @Column({ field: 'date_echeance', type: DataType.DATE })
  dateEcheance: Date

  @Column({ field: 'date_fin_reelle', type: DataType.DATE })
  dateFinReelle: Date | null

  @Column({ field: 'id_createur', type: DataType.STRING })
  idCreateur: string

  @Column({ field: 'type_createur', type: DataType.STRING })
  typeCreateur: Utilisateur.Type
}
