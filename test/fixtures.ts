import { DateTime } from 'luxon'
import { DateService } from '../src/building-blocks/date.service'
import { Action } from '../src/domain/action'
import { Jeune } from '../src/domain/jeune'
import { Utilisateur } from '../src/domain/utilisateur'

export const maintenant = DateTime.fromISO('2026-12-04T09:00:00', {
  zone: 'Europe/Paris'
})

export function dateServiceFige(date = maintenant): DateService {
  return { now: () => date }
}

export const unJeune = (surcharges: Partial<Jeune> = {}): Jeune => ({
  id: 'jeune-1',
  prenom: 'Kenji',
  nom: 'Girac',
  idConseiller: 'conseiller-1',
  ...surcharges
})

export const uneAction = (surcharges: Partial<Action> = {}): Action => ({
  id: '6f1c2d3e-0000-4000-8000-000000000001',
  idJeune: 'jeune-1',
  contenu: 'Mettre à jour mon CV',
  statut: Action.Statut.PAS_COMMENCEE,
  dateCreation: maintenant.minus({ days: 2 }),
  dateEcheance: maintenant.plus({ days: 1 }),
  createur: { id: 'conseiller-1', type: Utilisateur.Type.CONSEILLER },
  ...surcharges
})

export const unUtilisateurJeune = (id = 'jeune-1'): Utilisateur => ({
  id,
  type: Utilisateur.Type.JEUNE
})

export const unUtilisateurConseiller = (id = 'conseiller-1'): Utilisateur => ({
  id,
  type: Utilisateur.Type.CONSEILLER
})
