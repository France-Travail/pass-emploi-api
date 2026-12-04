import { DateTime } from 'luxon'

export const JeuneRepositoryToken = 'Jeune.Repository'

export interface Jeune {
  id: string
  prenom: string
  nom: string
  idConseiller: string
  // Token FCM de l'appareil, absent tant que l'app ne l'a pas transmis.
  pushNotificationToken?: string
  dateDerniereActualisationToken?: DateTime
}

export namespace Jeune {
  export interface Repository {
    get(id: string): Promise<Jeune | undefined>
    findAllByConseiller(idConseiller: string): Promise<Jeune[]>
    save(jeune: Jeune): Promise<void>
  }

  export function mettreAJourPushToken(
    jeune: Jeune,
    token: string,
    maintenant: DateTime
  ): Jeune {
    return {
      ...jeune,
      pushNotificationToken: token,
      dateDerniereActualisationToken: maintenant
    }
  }

  // Firebase a déclaré le token invalide (app désinstallée, token expiré) : on l'oublie.
  export function supprimerPushToken(jeune: Jeune): Jeune {
    return {
      ...jeune,
      pushNotificationToken: undefined,
      dateDerniereActualisationToken: undefined
    }
  }
}
