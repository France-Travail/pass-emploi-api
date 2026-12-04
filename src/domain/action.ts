import { DateTime } from 'luxon'
import { MauvaiseCommandeError } from '../building-blocks/domain-error'
import {
  emptySuccess,
  failure,
  Result,
  success
} from '../building-blocks/result'
import { Utilisateur } from './utilisateur'

export const ActionRepositoryToken = 'Action.Repository'

// Action = démarche que le jeune doit réaliser avant une date d'échéance
// (ex. « Mettre à jour mon CV »). Créée par le jeune ou par son conseiller.
export interface Action {
  id: string
  idJeune: string
  contenu: string
  description?: string
  statut: Action.Statut
  dateCreation: DateTime
  dateEcheance: DateTime
  dateFinReelle?: DateTime
  createur: Utilisateur
}

export namespace Action {
  export enum Statut {
    PAS_COMMENCEE = 'PAS_COMMENCEE',
    EN_COURS = 'EN_COURS',
    TERMINEE = 'TERMINEE',
    ANNULEE = 'ANNULEE'
  }

  export interface Repository {
    get(id: string): Promise<Action | undefined>
    findAllByJeune(idJeune: string): Promise<Action[]>
    findAllAvecEcheanceEntre(debut: DateTime, fin: DateTime): Promise<Action[]>
    save(action: Action): Promise<void>
    delete(id: string): Promise<void>
  }

  export interface InfosCreation {
    id: string
    idJeune: string
    contenu: string
    description?: string
    dateEcheance: DateTime
    createur: Utilisateur
  }

  export interface Modifications {
    contenu?: string
    description?: string
    statut?: Statut
    dateEcheance?: DateTime
  }

  export function creer(
    infos: InfosCreation,
    maintenant: DateTime
  ): Result<Action> {
    if (!infos.contenu.trim()) {
      return failure(new MauvaiseCommandeError('Le contenu est obligatoire'))
    }
    if (infos.dateEcheance < maintenant.startOf('day')) {
      return failure(
        new MauvaiseCommandeError("La date d'échéance ne peut pas être passée")
      )
    }
    return success({
      ...infos,
      statut: Statut.PAS_COMMENCEE,
      dateCreation: maintenant
    })
  }

  export function modifier(
    action: Action,
    modifications: Modifications,
    maintenant: DateTime
  ): Result<Action> {
    if (modifications.contenu !== undefined && !modifications.contenu.trim()) {
      return failure(new MauvaiseCommandeError('Le contenu est obligatoire'))
    }
    const statut = modifications.statut ?? action.statut
    return success({
      ...action,
      contenu: modifications.contenu ?? action.contenu,
      description: modifications.description ?? action.description,
      dateEcheance: modifications.dateEcheance ?? action.dateEcheance,
      statut,
      // La date de fin réelle suit le statut : posée à la clôture, retirée à la réouverture.
      dateFinReelle:
        statut === Statut.TERMINEE
          ? (action.dateFinReelle ?? maintenant)
          : undefined
    })
  }

  export function verifierQuePeutEtreSupprimee(action: Action): Result {
    if (action.statut === Statut.TERMINEE) {
      return failure(
        new MauvaiseCommandeError(
          'Une action terminée ne peut pas être supprimée'
        )
      )
    }
    return emptySuccess()
  }

  // Seules les actions encore ouvertes valent un rappel au jeune.
  export function estARappeler(action: Action): boolean {
    return (
      action.statut === Statut.PAS_COMMENCEE ||
      action.statut === Statut.EN_COURS
    )
  }
}
