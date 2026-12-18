import { DateTime } from 'luxon'
import { MauvaiseCommandeError } from '../building-blocks/types/domain-error'
import { failure, Result, success } from '../building-blocks/types/result'
import { CommunicationEnvoi } from './communication-envoi'
import { Notification } from './notification/notification'

export const CommunicationRepositoryToken = 'CommunicationRepositoryToken'

// Le contenu d'une communication NOTIFICATION devient le titre et le corps de la notification push.
const TITRE_NOTIFICATION_MAX = 50
const CONTENU_NOTIFICATION_MAX = 150

export interface Communication {
  idPopulation: string
  destinataire: Communication.Destinataire
  type: Communication.Type
  dateDebut: DateTime
  dateFin?: DateTime
  titre: string
  contenu: string
  ctaLabel?: string
  ctaUrl?: string
  ctaUrlAndroid?: string
  ctaUrlIos?: string
  typeNotification?: Notification.Type
  push?: boolean
}

export namespace Communication {
  export enum Destinataire {
    JEUNE = 'JEUNE',
    CONSEILLER = 'CONSEILLER'
  }

  export enum Type {
    IN_APP = 'IN_APP',
    NOTIFICATION = 'NOTIFICATION'
  }

  export enum StatutEnvoi {
    A_ENVOYER = 'A_ENVOYER',
    EN_COURS = 'EN_COURS',
    ENVOYEE = 'ENVOYEE',
    ANNULEE = 'ANNULEE',
    EN_ERREUR = 'EN_ERREUR'
  }

  export interface AEnvoyer {
    id: number
    idPopulation: string
    titre: string
    contenu: string
    typeNotification?: Notification.Type
    push: boolean
    echecsConsecutifs: number
  }

  export function estModifiable(statut: StatutEnvoi | null): boolean {
    return statut === null || statut === StatutEnvoi.A_ENVOYER
  }

  export interface MessageInformatif {
    id: number
    titre: string
    contenu: string
  }

  export interface Cta {
    label: string
    urlAndroid: string
    urlIos: string
  }

  export interface MessageInformatifJeune extends MessageInformatif {
    cta?: Cta
  }

  export interface CtaConseiller {
    label: string
    url: string
  }

  export interface MessageInformatifConseiller extends MessageInformatif {
    cta?: CtaConseiller
  }

  export interface Repository {
    // Visible entre date_debut (incluse) et date_fin (exclue) ; s'il y en a plusieurs, celle dont la fin est la plus proche.
    getMessageInformatifDuConseiller(
      idsPopulations: string[],
      maintenant: DateTime
    ): Promise<MessageInformatifConseiller | undefined>

    getMessageInformatifDuJeune(
      idsPopulations: string[],
      maintenant: DateTime
    ): Promise<MessageInformatifJeune | undefined>

    recupererEnvoiEnCours(): Promise<AEnvoyer | undefined>

    // Réclame atomiquement la première NOTIFICATION A_ENVOYER due (JEUNE, push non nul) et fige sa population. undefined si aucune ou si un autre tick l'a prise.
    demarrerProchainEnvoi(maintenant: DateTime): Promise<AEnvoyer | undefined>

    libererEnvoisBloques(
      idCommunication: number,
      avant: DateTime
    ): Promise<number>

    reserverEnvois(
      idCommunication: number,
      nombre: number,
      maintenant: DateTime
    ): Promise<Array<{ idJeune: string; token: string | null }>>

    marquerEnvoi(
      idCommunication: number,
      idJeune: string,
      statut: CommunicationEnvoi.Statut,
      maintenant: DateTime
    ): Promise<void>

    // EN_COURS → A_ENVOYER
    rendreEnvois(idCommunication: number, idsJeunes: string[]): Promise<void>

    compterEnvois(
      idCommunication: number
    ): Promise<CommunicationEnvoi.Compteurs>

    // Retourne le nouveau echecs_consecutifs.
    enregistrerEchecDeLot(idCommunication: number): Promise<number>

    reinitialiserEchecsDeLot(idCommunication: number): Promise<void>

    // Passe en statut terminal, pose envoi_termine_le et fige nb_envoyees / nb_erreurs / nb_tokens_invalides.
    terminerEnvoi(
      idCommunication: number,
      statut: StatutEnvoi.ENVOYEE | StatutEnvoi.ANNULEE | StatutEnvoi.EN_ERREUR,
      maintenant: DateTime
    ): Promise<void>

    compterDestinataires(idPopulation: string, push: boolean): Promise<number>
  }

  export function creer(aCreer: Communication): Result<Communication> {
    if (!aCreer.dateDebut.isValid) {
      return failure(new MauvaiseCommandeError('Date de début invalide'))
    }
    if (aCreer.dateFin) {
      if (!aCreer.dateFin.isValid) {
        return failure(new MauvaiseCommandeError('Date de fin invalide'))
      }
      if (aCreer.dateDebut >= aCreer.dateFin) {
        return failure(
          new MauvaiseCommandeError(
            'La date de début doit précéder la date de fin'
          )
        )
      }
    }
    const aUnCta = [
      aCreer.ctaLabel,
      aCreer.ctaUrl,
      aCreer.ctaUrlAndroid,
      aCreer.ctaUrlIos
    ].some(Boolean)
    if (aCreer.type === Type.NOTIFICATION) {
      if (aCreer.destinataire !== Destinataire.JEUNE) {
        return failure(
          new MauvaiseCommandeError(
            'Une communication NOTIFICATION ne peut cibler que les JEUNE'
          )
        )
      }
      if (aCreer.dateFin) {
        return failure(
          new MauvaiseCommandeError(
            'dateFin est réservée aux communications IN_APP : une NOTIFICATION envoyée ne peut pas être rappelée'
          )
        )
      }
      if (aUnCta) {
        return failure(
          new MauvaiseCommandeError(
            'ctaLabel, ctaUrl, ctaUrlAndroid et ctaUrlIos sont réservés aux communications IN_APP'
          )
        )
      }
      if (aCreer.push == null) {
        return failure(
          new MauvaiseCommandeError(
            'push est requis pour une communication NOTIFICATION'
          )
        )
      }
      if (aCreer.titre.length > TITRE_NOTIFICATION_MAX) {
        return failure(
          new MauvaiseCommandeError(
            `Le titre d'une communication NOTIFICATION est limité à ${TITRE_NOTIFICATION_MAX} caractères`
          )
        )
      }
      if (aCreer.contenu.length > CONTENU_NOTIFICATION_MAX) {
        return failure(
          new MauvaiseCommandeError(
            `Le contenu d'une communication NOTIFICATION est limité à ${CONTENU_NOTIFICATION_MAX} caractères`
          )
        )
      }
    } else {
      if (aCreer.typeNotification) {
        return failure(
          new MauvaiseCommandeError(
            'typeNotification est réservé aux communications NOTIFICATION'
          )
        )
      }
      if (aCreer.push !== undefined) {
        return failure(
          new MauvaiseCommandeError(
            'push est réservé aux communications NOTIFICATION'
          )
        )
      }
      if (aUnCta) {
        const erreurCta =
          aCreer.destinataire === Destinataire.CONSEILLER
            ? erreurCtaConseiller(aCreer)
            : erreurCtaJeune(aCreer)
        if (erreurCta) return failure(erreurCta)
      }
    }
    return success({ ...aCreer })
  }

  function erreurCtaConseiller(
    aCreer: Communication
  ): MauvaiseCommandeError | undefined {
    if (aCreer.ctaUrlAndroid || aCreer.ctaUrlIos) {
      return new MauvaiseCommandeError(
        "ctaUrlAndroid et ctaUrlIos sont réservés aux communications JEUNE : le bouton d'une communication CONSEILLER prend ctaLabel et ctaUrl"
      )
    }
    if (!aCreer.ctaLabel || !aCreer.ctaUrl) {
      return new MauvaiseCommandeError(
        'ctaLabel et ctaUrl doivent être renseignés ensemble ou absents ensemble'
      )
    }
    if (!estUnLienHttps(aCreer.ctaUrl)) {
      return new MauvaiseCommandeError(
        'ctaUrl doit être une adresse web complète commençant par https://'
      )
    }
    return undefined
  }

  function erreurCtaJeune(
    aCreer: Communication
  ): MauvaiseCommandeError | undefined {
    if (aCreer.ctaUrl) {
      return new MauvaiseCommandeError(
        "ctaUrl est réservé aux communications CONSEILLER : le bouton d'une communication JEUNE prend ctaLabel, ctaUrlAndroid et ctaUrlIos"
      )
    }
    if (!aCreer.ctaLabel || !aCreer.ctaUrlAndroid || !aCreer.ctaUrlIos) {
      return new MauvaiseCommandeError(
        'ctaLabel, ctaUrlAndroid et ctaUrlIos doivent être renseignés ensemble ou absents ensemble'
      )
    }
    return undefined
  }

  function estUnLienHttps(url: string): boolean {
    try {
      return new URL(url).protocol === 'https:'
    } catch {
      return false
    }
  }
}
