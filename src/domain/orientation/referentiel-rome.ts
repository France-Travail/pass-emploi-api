import { DateTime } from 'luxon'

export const ReferentielRomeRepositoryToken = 'ReferentielRomeRepositoryToken'

export namespace ReferentielRome {
  export interface FicheCandidate {
    codeRome: string
    dateMaj: DateTime
    codesCentreInteret: string[]
  }

  export interface ContexteTravail {
    categorie: string
    libelle: string
  }

  export interface FicheMetier {
    codeRome: string
    libelle: string
    definition: string | null
    accesEmploi: string | null
    contextesTravail: ContexteTravail[]
  }

  export interface Repository {
    trouverFichesActivesLiees(
      codesCentreInteret: string[]
    ): Promise<FicheCandidate[]>

    recupererFiches(codesRome: string[]): Promise<FicheMetier[]>
  }
}
