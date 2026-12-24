import { Exploration } from './exploration'

export const MetierFavoriRepositoryToken = 'MetierFavoriRepositoryToken'

export namespace MetierFavori {
  export interface Repository {
    recupererDuJeune(idJeune: string): Promise<Exploration.Proposition[]>

    retirer(idJeune: string, codeRome: string): Promise<void>
  }
}
