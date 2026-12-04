export interface DomainError {
  readonly code: string
  readonly message: string
}

export class NonTrouveError implements DomainError {
  static CODE = 'NON_TROUVE'
  readonly code = NonTrouveError.CODE
  readonly message: string

  constructor(entite: string, id: string) {
    this.message = `${entite} ${id} non trouvé(e)`
  }
}

export class DroitsInsuffisantsError implements DomainError {
  static CODE = 'DROITS_INSUFFISANTS'
  readonly code = DroitsInsuffisantsError.CODE
  readonly message = "Vous n'avez pas le droit d'effectuer cette action"
}

export class MauvaiseCommandeError implements DomainError {
  static CODE = 'MAUVAISE_COMMANDE'
  readonly code = MauvaiseCommandeError.CODE

  constructor(readonly message: string) {}
}
