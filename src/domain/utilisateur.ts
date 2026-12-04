// Utilisateur authentifié à l'origine de la requête (dans la vraie API : issu du JWT OIDC).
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
