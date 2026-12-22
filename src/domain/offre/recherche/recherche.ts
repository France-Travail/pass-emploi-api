import { Injectable } from '@nestjs/common'
import { DateTime } from 'luxon'
import { Offre } from '../offre'
import * as _Suggestion from './suggestion/suggestion'
import { MauvaiseCommandeError } from '../../../building-blocks/types/domain-error'
import { Result, failure, success } from '../../../building-blocks/types/result'

export const RecherchesRepositoryToken = 'RecherchesRepositoryToken'

export interface Recherche {
  id: string
  type: Recherche.Type
  titre: string
  metier?: string
  localisation?: string
  criteres: Recherche.Emploi | Recherche.ServiceCivique | Recherche.Immersion
  idJeune: string
  dateCreation: DateTime
  dateDerniereRecherche: DateTime
  etat: Recherche.Etat
}

export namespace Recherche {
  export import Suggestion = _Suggestion.Suggestion

  export const DISTANCE_PAR_DEFAUT = 10

  export enum Type {
    OFFRES_EMPLOI = 'OFFRES_EMPLOI',
    OFFRES_IMMERSION = 'OFFRES_IMMERSION',
    OFFRES_ALTERNANCE = 'OFFRES_ALTERNANCE',
    OFFRES_SERVICES_CIVIQUE = 'OFFRES_SERVICES_CIVIQUE'
  }

  export enum Etat {
    SUCCES = 'SUCCES',
    ECHEC = 'ECHEC'
  }

  export namespace Geometrie {
    export const PROJECTION_WGS84 = 4326
  }

  // Le mot-clé arrive régulièrement avec des espaces parasites autour : sans
  // normalisation, "Serveur " et "Serveur" restent deux alertes distinctes.
  // Sert de clé de dédoublonnage, donc à appliquer avant toute comparaison
  export function normaliserLesCriteres(
    type: Type,
    criteres: Emploi | ServiceCivique | Immersion
  ): Emploi | ServiceCivique | Immersion {
    const estUneRechercheEmploi =
      type === Type.OFFRES_EMPLOI || type === Type.OFFRES_ALTERNANCE
    if (!estUneRechercheEmploi) {
      return criteres
    }

    const criteresEmploi = criteres as Emploi
    if (criteresEmploi.q === undefined) {
      return criteres
    }
    return { ...criteresEmploi, q: criteresEmploi.q.trim() }
  }

  export interface Repository {
    get(idRecherche: string): Promise<Recherche | undefined>

    trouverParCriteres(
      idJeune: string,
      type: Recherche.Type,
      criteres:
        Recherche.Emploi | Recherche.ServiceCivique | Recherche.Immersion
    ): Promise<Recherche | undefined>

    save(recherche: Recherche): Promise<void>

    update(recherche: Recherche): Promise<void>

    findAvantDate(
      typeRecherches: Recherche.Type[],
      nombreRecherches: number,
      date: DateTime
    ): Promise<Recherche[]>

    delete(idRecherche: string): Promise<void>

    existe(idRecherche: string, idJeune: string): Promise<boolean>

    trouverLesRecherchesImmersions(
      criteres: Recherche.Immersion,
      limit: number,
      offset: number
    ): Promise<Recherche[]>

    trouverLesRecherchesServicesCiviques(
      query: Recherche.ServiceCivique,
      limit: number,
      offset: number,
      dateDerniereRecherche: DateTime
    ): Promise<Recherche[]>
  }

  export interface Emploi {
    q?: string
    departement?: string
    alternance?: boolean
    experience?: Offre.Emploi.Experience[]
    debutantAccepte?: boolean
    contrat?: Offre.Emploi.Contrat[]
    duree?: Offre.Emploi.Duree[]
    rayon?: number
    commune?: string
    minDateCreation?: string
  }

  export interface Immersion {
    rome: string
    lat: number
    lon: number
    distance?: number
  }

  export interface ServiceCivique {
    // Plusieurs types pour une alerte de volontariat (sapeurs-pompiers et
    // réserve opérationnelle) ; absent = service civique
    typeMission?: Offre.Engagement.TypeMission | Offre.Engagement.TypeMission[]
    lat?: number
    lon?: number
    distance?: number
    dateDeDebutMinimum?: string
    dateDeDebutMaximum?: string
    domaine?: string
    dateDeCreationMinimum?: string
  }

  @Injectable()
  export class Factory {
    buildRechercheFromSuggestion(
      suggestion: Suggestion.Acceptee
    ): Result<Recherche> {
      if (!suggestion.criteres) {
        return failure(
          new MauvaiseCommandeError("La suggestion n'a pas de criteres")
        )
      }
      return success({
        id: suggestion.idRecherche,
        type: suggestion.type,
        titre: suggestion.informations.titre,
        metier: suggestion.informations.metier,
        localisation: suggestion.informations.localisation,
        criteres: suggestion.criteres,
        idJeune: suggestion.idJeune,
        dateCreation: suggestion.dateCreationRecherche,
        dateDerniereRecherche: suggestion.dateCreationRecherche,
        etat: Recherche.Etat.SUCCES
      })
    }
  }
}
