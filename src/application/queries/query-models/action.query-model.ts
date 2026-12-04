import { Action } from '../../../domain/action'
import { Utilisateur } from '../../../domain/utilisateur'

// DTO de réponse : le domaine (DateTime luxon) ne sort jamais tel quel de l'API.
export interface ActionQueryModel {
  id: string
  idJeune: string
  contenu: string
  description?: string
  statut: Action.Statut
  dateCreation: string
  dateEcheance: string
  dateFinReelle?: string
  createur: Utilisateur
}

export function toActionQueryModel(action: Action): ActionQueryModel {
  return {
    id: action.id,
    idJeune: action.idJeune,
    contenu: action.contenu,
    description: action.description,
    statut: action.statut,
    dateCreation: action.dateCreation.toISO()!,
    dateEcheance: action.dateEcheance.toISO()!,
    dateFinReelle: action.dateFinReelle?.toISO() ?? undefined,
    createur: action.createur
  }
}
