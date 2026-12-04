export const JeuneRepositoryToken = 'Jeune.Repository'

export interface Jeune {
  id: string
  prenom: string
  nom: string
  idConseiller: string
}

export namespace Jeune {
  export interface Repository {
    get(id: string): Promise<Jeune | undefined>
  }
}
