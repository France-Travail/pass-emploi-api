export const ConseillerRepositoryToken = 'Conseiller.Repository'

export interface Conseiller {
  id: string
  prenom: string
  nom: string
}

export namespace Conseiller {
  export interface Repository {
    get(id: string): Promise<Conseiller | undefined>
  }
}
