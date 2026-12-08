import { Injectable } from '@nestjs/common'
import { DateTime } from 'luxon'
import { DateService } from '../../utils/date-service'
import { IdService } from '../../utils/id-service'
import { RuntimeException } from '@nestjs/core/errors/exceptions/runtime.exception'
import type { Conseiller as ConseillerAccompagnant } from '../milo/conseiller'
import {
  estConseilDepartemental,
  estDispositifNonAccompagne,
  estFranceTravail,
  estMilo,
  Profil
} from '../profil'
import * as _ConfigurationApplication from './configuration-application'

export type DispositifNonAccompagne =
  Profil.Dispositif.DEMANDEUR_D_EMPLOI | Profil.Dispositif.ESPACE_CANDIDAT
import { TIMEZONE_PAR_DEFAUT } from './configuration-application'
import * as _PoleEmploi from './jeune.pole-emploi'

export const JeuneRepositoryToken = 'JeuneRepositoryToken'
export const JeuneConfigurationApplicationRepositoryToken =
  'JeuneConfigurationApplicationRepositoryToken'
export const JeunePoleEmploiRepositoryToken = 'JeunePoleEmploiRepositoryToken'

export interface Jeune {
  id: string
  firstName: string
  lastName: string
  creationDate: DateTime
  datePremiereConnexion?: DateTime
  dateDerniereConnexion?: DateTime
  dateFinCEJ?: DateTime
  structure: Profil.Structure
  isActivated: boolean
  email?: string
  idPartenaire?: string
  configuration: Jeune.ConfigurationApplication
  preferences: Jeune.Preferences
  dateSignatureCGU?: DateTime
  peutVoirLeComptageDesHeures?: boolean
  conseiller?: Jeune.Conseiller
  conseillerInitial?: Jeune.ConseillerInitial
  dispositif: Profil.Dispositif | null
}

export namespace Jeune {
  export import ConfigurationApplication = _ConfigurationApplication.ConfigurationApplication

  export import Preferences = _ConfigurationApplication.ConfigurationApplication.Preferences

  export import PoleEmploi = _PoleEmploi.JeunePoleEmploi

  export interface Conseiller {
    id: string
    firstName: string
    lastName: string
    email?: string
    idAgence?: string
  }

  export interface ConseillerInitial {
    id: string
  }

  export enum TypeTransfert {
    DEFINITIF = 'DEFINITIF',
    TEMPORAIRE = 'TEMPORAIRE',
    DEFINITIF_SUPPORT = 'DEFINITIF_SUPPORT',
    TEMPORAIRE_SUPPORT = 'TEMPORAIRE_SUPPORT',
    RECUPERATION = 'RECUPERATION'
  }

  export function mettreAJourIdPartenaire(
    jeune: Jeune,
    idPartenaire: string
  ): Jeune {
    return {
      ...jeune,
      idPartenaire
    }
  }

  function autoriseAVoirLeComptage(
    structure: Profil.Structure,
    dispositif: Profil.Dispositif | null
  ): boolean {
    return estMilo(structure) && dispositif === Profil.Dispositif.CEJ
  }

  export function mettreAJourDispositif(
    jeune: Jeune,
    dispositif: Profil.Dispositif
  ): Jeune {
    return {
      ...jeune,
      dispositif,
      peutVoirLeComptageDesHeures: autoriseAVoirLeComptage(
        jeune.structure,
        dispositif
      )
        ? jeune.peutVoirLeComptageDesHeures
        : false
    }
  }

  export function mettreAJourPeutVoirComptageDesHeures(
    jeune: Jeune,
    peutVoirLeComptageDesHeures: boolean
  ): Jeune {
    if (!autoriseAVoirLeComptage(jeune.structure, jeune.dispositif))
      return jeune
    return {
      ...jeune,
      peutVoirLeComptageDesHeures: peutVoirLeComptageDesHeures
    }
  }

  export interface Repository {
    get(id: string): Promise<Jeune | undefined>

    findAll(ids: string[]): Promise<Jeune[]>

    existe(id: string): Promise<boolean>

    // Peut ramener un jeune non accompagné (reprise en accompagnement) : le
    // discriminant est estDispositifNonAccompagne(dispositif), pas l'absence de
    // conseiller — un jeune Conseil départemental a un dispositif null.
    getByEmail(
      email: string,
      options?: { includeConseiller: boolean }
    ): Promise<Jeune | undefined>

    save(jeune: Jeune): Promise<void>

    findAllJeunesByConseiller(idConseiller: string): Promise<Jeune[]>

    findAllJeunesByIdsAndConseiller(
      idsJeunes: string[],
      idConseiller: string
    ): Promise<Jeune[]>

    findAllJeunesByConseillerInitial(idConseiller: string): Promise<Jeune[]>

    findAllByIdStructureMilo(idStructureMilo: string): Promise<Jeune[]>

    supprimer(idJeune: string): Promise<void>

    supprimerEnMasse(idsJeunes: string[]): Promise<string[]>

    transferAndSaveAll(
      jeunes: Jeune[],
      idConseillerCible: string,
      idConseillerSource: string,
      idConseillerQuiTransfert: string,
      typeTransfert: Jeune.TypeTransfert
    ): Promise<void>

    saveAllJeuneTransferes(jeunes: Jeune[]): Promise<void>

    reinitialiserDatePremiereConnexion(idJeune: string): Promise<void>

    enregistrerRepriseInvite(
      idJeune: string,
      reprise: {
        datePremiereUtilisation: DateTime
        dateSignatureCGU?: DateTime
      }
    ): Promise<void>

    changerDispositifDesJeunesDuConseiller(
      idConseiller: string,
      dispositif: Profil.Dispositif
    ): Promise<string[]>

    recupererIdsAuthentificationDuDispositif(
      dispositif: Profil.Dispositif,
      taille: number,
      apresIdAuthentification?: string
    ): Promise<string[]>

    // Sans effet sur un jeune accompagné ou déjà dans ce dispositif : renvoie
    // true seulement si le dispositif a changé.
    changerDispositifNonAccompagne(
      idAuthentification: string,
      dispositif: DispositifNonAccompagne
    ): Promise<boolean>
  }

  @Injectable()
  export class Factory {
    constructor(
      private dateService: DateService,
      private idService: IdService
    ) {}

    creer(jeuneACreer: Factory.ACreer): Jeune {
      const id = this.idService.uuid()
      return {
        id: id,
        firstName: jeuneACreer.prenom,
        lastName: jeuneACreer.nom,
        email: jeuneACreer.email,
        isActivated: false,
        creationDate: this.dateService.now(),
        conseiller: {
          id: jeuneACreer.conseiller.id,
          lastName: jeuneACreer.conseiller.lastName,
          firstName: jeuneACreer.conseiller.firstName,
          email: jeuneACreer.conseiller.email
        },
        structure: jeuneACreer.structure,
        preferences: {
          partageFavoris: true,
          alertesOffres: true,
          messages: true,
          creationActionConseiller: true,
          rendezVousSessions: true,
          rappelActions: true,
          actualitesMilo: true
        },
        idPartenaire: jeuneACreer.idPartenaire,
        configuration: {
          idJeune: id,
          fuseauHoraire: TIMEZONE_PAR_DEFAUT
        },
        dispositif: jeuneACreer.dispositif,
        peutVoirLeComptageDesHeures: autoriseAVoirLeComptage(
          jeuneACreer.structure,
          jeuneACreer.dispositif
        )
          ? jeuneACreer.peutVoirLeCompteurDesHeures
          : false
      }
    }

    // Jeune créé au login FT Connect sans conseiller (demandeur d'emploi, espace candidat)
    creerNonAccompagne(jeuneACreer: Factory.NonAccompagneACreer): Jeune {
      const id = this.idService.uuid()
      const maintenant = this.dateService.now()
      return {
        id: id,
        firstName: jeuneACreer.prenom,
        lastName: jeuneACreer.nom,
        email: jeuneACreer.email,
        isActivated: true,
        creationDate: maintenant,
        datePremiereConnexion: maintenant,
        dateDerniereConnexion: maintenant,
        structure: Profil.Structure.FRANCE_TRAVAIL,
        dispositif: jeuneACreer.dispositif,
        preferences: {
          partageFavoris: true,
          alertesOffres: true,
          messages: false,
          creationActionConseiller: false,
          rendezVousSessions: true,
          rappelActions: true,
          actualitesMilo: false
        },
        configuration: {
          idJeune: id,
          fuseauHoraire: TIMEZONE_PAR_DEFAUT
        }
      }
    }
  }

  export namespace Factory {
    export interface ACreer {
      prenom: string
      nom: string
      email: string
      conseiller: Conseiller
      structure: Profil.Structure
      idPartenaire?: string
      dispositif: Profil.Dispositif | null
      peutVoirLeCompteurDesHeures?: boolean
    }

    export interface NonAccompagneACreer {
      prenom: string
      nom: string
      email?: string
      dispositif: DispositifNonAccompagne
    }
  }

  export function changerDeConseiller(
    jeunes: Jeune[],
    conseillerCible: Conseiller,
    idConseillerSource: string,
    estTemporaire: boolean
  ): Jeune[] {
    return jeunes.map(jeune => ({
      ...jeune,
      conseiller: {
        id: conseillerCible.id,
        firstName: conseillerCible.firstName,
        lastName: conseillerCible.lastName,
        email: conseillerCible.email
      },
      conseillerInitial: mapConseillerInitial(
        jeune,
        idConseillerSource,
        conseillerCible.id,
        estTemporaire
      )
    }))
  }

  export function recupererLesJeunes(
    jeunes: Jeune[],
    conseillerCible: Conseiller
  ): Jeune[] {
    return jeunes.map(jeune => ({
      ...jeune,
      conseiller: {
        id: conseillerCible.id,
        firstName: conseillerCible.firstName,
        lastName: conseillerCible.lastName,
        email: conseillerCible.email
      },
      conseillerInitial: undefined
    }))
  }

  export function separerLesJeunesParConseillerActuel(
    jeunes: Jeune[]
  ): Record<string, Jeune[]> {
    return jeunes.reduce(
      (res, jeuneActuel) => {
        if (res[jeuneActuel.conseiller!.id]) {
          res[jeuneActuel.conseiller!.id].push(jeuneActuel)
        } else {
          res[jeuneActuel.conseiller!.id] = [jeuneActuel]
        }
        return res
      },
      {} as Record<string, Jeune[]>
    )
  }

  export function estSuiviTemporairement(jeune: Jeune): boolean {
    return Boolean(jeune.conseillerInitial)
  }

  export function estAccompagne(jeune: Jeune): boolean {
    return (
      Boolean(jeune.conseiller) || !estDispositifNonAccompagne(jeune.dispositif)
    )
  }

  export function reprendreEnAccompagnement(
    jeune: Jeune,
    conseiller: ConseillerAccompagnant
  ): Jeune {
    return {
      ...jeune,
      conseiller: {
        id: conseiller.id,
        lastName: conseiller.lastName,
        firstName: conseiller.firstName,
        email: conseiller.email
      },
      structure: conseiller.structure,
      dispositif: dispositifDuJeuneAccompagnePar(conseiller),
      preferences: {
        ...jeune.preferences,
        messages: true,
        creationActionConseiller: true
      }
    }
  }

  export function correspondALIdentite(
    jeune: Jeune,
    identite: { nom: string; prenom: string }
  ): boolean {
    return (
      normaliserPourComparaison(jeune.lastName) ===
        normaliserPourComparaison(identite.nom) &&
      normaliserPourComparaison(jeune.firstName) ===
        normaliserPourComparaison(identite.prenom)
    )
  }

  export function rattacherAUneMissionLocale(
    jeune: Jeune,
    conseiller: ConseillerAccompagnant,
    rattachement: {
      idPartenaire: string
      dispositif: Profil.DispositifMilo
      peutVoirLeCompteurDesHeures: boolean
    }
  ): Jeune {
    const structure = Profil.Structure.MILO
    return {
      ...jeune,
      conseiller: {
        id: conseiller.id,
        lastName: conseiller.lastName,
        firstName: conseiller.firstName,
        email: conseiller.email
      },
      conseillerInitial: undefined,
      structure,
      dispositif: rattachement.dispositif,
      idPartenaire: rattachement.idPartenaire,
      peutVoirLeComptageDesHeures: autoriseAVoirLeComptage(
        structure,
        rattachement.dispositif
      )
        ? rattachement.peutVoirLeCompteurDesHeures
        : false,
      preferences: {
        ...jeune.preferences,
        messages: true,
        creationActionConseiller: true,
        actualitesMilo: true
      }
    }
  }

  // Le jeune hérite du dispositif de son conseiller FT (null pour le Conseil départemental).
  export function dispositifDuJeuneAccompagnePar(
    conseiller: ConseillerAccompagnant
  ): Profil.Dispositif | null {
    const conseillerFTConnectAccompagnant =
      (estFranceTravail(conseiller.structure) ||
        estConseilDepartemental(conseiller.structure)) &&
      !estDispositifNonAccompagne(conseiller.dispositif)
    if (!conseillerFTConnectAccompagnant) {
      throw new RuntimeException()
    }
    return conseiller.dispositif
  }
}

function normaliserPourComparaison(valeur: string): string {
  return valeur
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z]/gi, '')
    .toLowerCase()
}

function mapConseillerInitial(
  jeune: Jeune,
  idConseillerSource: string,
  idConseillerCible: string,
  estTemporaire: boolean
): Jeune.ConseillerInitial | undefined {
  if (idConseillerCible === jeune.conseillerInitial?.id) {
    return undefined
  }
  if (estTemporaire) {
    return jeune.conseillerInitial ?? { id: idConseillerSource }
  }
  return undefined
}
