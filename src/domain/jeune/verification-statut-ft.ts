import { Authentification } from '../authentification'
import { estDispositifNonAccompagne, estFranceTravail, Profil } from '../profil'
import { DispositifNonAccompagne } from './jeune'

export namespace VerificationStatutFT {
  export const DISPOSITIFS_VERIFIES: readonly DispositifNonAccompagne[] = [
    Profil.Dispositif.DEMANDEUR_D_EMPLOI,
    Profil.Dispositif.ESPACE_CANDIDAT
  ]

  // Éligibilité métier seulement : la fréquence des appels à France Travail
  // est gérée par connect.
  export function doitVerifierStatutFT(
    utilisateur: Pick<Authentification.Utilisateur, 'type' | 'profil'>
  ): boolean {
    return (
      Authentification.estJeune(utilisateur.type) &&
      estFranceTravail(utilisateur.profil.structure) &&
      estDispositifNonAccompagne(utilisateur.profil.dispositif)
    )
  }
}
