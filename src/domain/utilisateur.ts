export interface Utilisateur {
  id: string
  type: Utilisateur.Type
}

export namespace Utilisateur {
  export enum Type {
    JEUNE = 'JEUNE',
    CONSEILLER = 'CONSEILLER'
  }
}
