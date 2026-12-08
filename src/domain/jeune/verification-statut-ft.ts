import { DateTime, Duration } from 'luxon'
import { estDispositifNonAccompagne, estFranceTravail, Profil } from '../profil'

export const VerificationStatutFTRepositoryToken =
  'VerificationStatutFTRepositoryToken'

// Statut France Travail d'un jeune non accompagné (demandeur d'emploi ou espace
// candidat), revérifié par connect au refresh de token
export interface VerificationStatutFT {
  idJeune: string
  structure: Profil.Structure
  dispositif: Profil.Dispositif | null
  aUnConseiller: boolean
  dateVerification?: DateTime
  dateEchec?: DateTime
  aReverifier: boolean
}

export namespace VerificationStatutFT {
  export type DispositifVerifie =
    Profil.Dispositif.DEMANDEUR_D_EMPLOI | Profil.Dispositif.ESPACE_CANDIDAT

  export const DISPOSITIFS_VERIFIES: readonly DispositifVerifie[] = [
    Profil.Dispositif.DEMANDEUR_D_EMPLOI,
    Profil.Dispositif.ESPACE_CANDIDAT
  ]

  export const DELAI_ENTRE_VERIFICATIONS = Duration.fromObject({ hours: 24 })
  export const DELAI_APRES_ECHEC = Duration.fromObject({ hours: 1 })

  export interface Repository {
    // Verrouille la ligne du jeune jusqu'à la fin de la transaction en cours
    getPourMiseAJour(
      idAuthentification: string
    ): Promise<VerificationStatutFT | undefined>

    get(idJeune: string): Promise<VerificationStatutFT | undefined>

    save(verification: VerificationStatutFT): Promise<void>
  }

  export function estJeuneFTNonAccompagne(
    verification: Pick<
      VerificationStatutFT,
      'structure' | 'dispositif' | 'aUnConseiller'
    >
  ): boolean {
    return (
      estFranceTravail(verification.structure) &&
      estDispositifNonAccompagne(verification.dispositif) &&
      !verification.aUnConseiller
    )
  }

  // L'échec récent passe avant « à revérifier » : un jeune marqué à revérifier
  // ne doit pas relancer FT à chaque refresh pendant une panne.
  export function doitVerifierStatutFT(
    verification: VerificationStatutFT,
    maintenant: DateTime
  ): boolean {
    if (!estJeuneFTNonAccompagne(verification)) return false
    if (
      verification.dateEchec &&
      maintenant < verification.dateEchec.plus(DELAI_APRES_ECHEC)
    ) {
      return false
    }
    if (verification.aReverifier) return true
    if (
      verification.dateVerification &&
      maintenant < verification.dateVerification.plus(DELAI_ENTRE_VERIFICATIONS)
    ) {
      return false
    }
    return true
  }

  export function enregistrerEchec(
    verification: VerificationStatutFT,
    maintenant: DateTime
  ): VerificationStatutFT {
    return { ...verification, dateEchec: maintenant }
  }

  // Un jeune repris par un conseiller entre la demande et la réponse de FT
  // garde son dispositif d'accompagnement : seule la date est enregistrée.
  export function enregistrerVerification(
    verification: VerificationStatutFT,
    dispositif: DispositifVerifie,
    maintenant: DateTime
  ): VerificationStatutFT {
    return {
      ...verification,
      dateVerification: maintenant,
      aReverifier: false,
      dispositif: estJeuneFTNonAccompagne(verification)
        ? dispositif
        : verification.dispositif
    }
  }
}
