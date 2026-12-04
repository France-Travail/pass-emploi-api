import { DateTime } from 'luxon'
import { Action } from '../../domain/action'
import { Conseiller } from '../../domain/conseiller'
import { Jeune } from '../../domain/jeune'
import { Utilisateur } from '../../domain/utilisateur'

// Jeu de données chargé au démarrage pour pouvoir appeler l'API tout de suite.

export const conseillersDeDemo: Conseiller[] = [
  { id: 'conseiller-1', prenom: 'Nils', nom: 'Tavernier' },
  { id: 'conseiller-2', prenom: 'Albert', nom: 'Durant' }
]

export const jeunesDeDemo: Jeune[] = [
  {
    id: 'jeune-1',
    prenom: 'Kenji',
    nom: 'Girac',
    idConseiller: 'conseiller-1'
  },
  {
    id: 'jeune-2',
    prenom: 'Lucie',
    nom: 'Martin',
    idConseiller: 'conseiller-1'
  },
  { id: 'jeune-3', prenom: 'Paul', nom: 'Dupont', idConseiller: 'conseiller-2' }
]

export function actionsDeDemo(maintenant: DateTime): Action[] {
  const demain = maintenant
    .plus({ days: 1 })
    .set({ hour: 10, minute: 0, second: 0, millisecond: 0 })
  const parConseiller1 = {
    id: 'conseiller-1',
    type: Utilisateur.Type.CONSEILLER
  }
  const parJeune1 = { id: 'jeune-1', type: Utilisateur.Type.JEUNE }

  return [
    {
      id: 'action-1',
      idJeune: 'jeune-1',
      contenu: 'Mettre à jour mon CV',
      statut: Action.Statut.PAS_COMMENCEE,
      dateCreation: maintenant.minus({ days: 3 }),
      dateEcheance: demain,
      createur: parConseiller1
    },
    {
      id: 'action-2',
      idJeune: 'jeune-1',
      contenu: 'Postuler à 3 offres',
      description: 'Offres de vendeur sur Paris',
      statut: Action.Statut.EN_COURS,
      dateCreation: maintenant.minus({ days: 2 }),
      dateEcheance: demain,
      createur: parJeune1
    },
    {
      id: 'action-3',
      idJeune: 'jeune-1',
      contenu: "S'inscrire à l'atelier CV",
      statut: Action.Statut.TERMINEE,
      dateCreation: maintenant.minus({ days: 5 }),
      dateEcheance: demain,
      dateFinReelle: maintenant.minus({ days: 1 }),
      createur: parConseiller1
    },
    {
      id: 'action-4',
      idJeune: 'jeune-2',
      contenu: "Préparer l'entretien chez Decathlon",
      statut: Action.Statut.PAS_COMMENCEE,
      dateCreation: maintenant.minus({ days: 1 }),
      dateEcheance: maintenant.plus({ days: 5 }),
      createur: parConseiller1
    }
  ]
}
