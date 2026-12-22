import * as _Favori from './favori/favori'
import * as _Recherche from './recherche/recherche'

export namespace Offre {
  export import Favori = _Favori.Favori

  export import Recherche = _Recherche.Recherche

  export namespace Emploi {
    export enum Contrat {
      cdi = 'CDI',
      cdd = 'CDD-interim-saisonnier',
      autre = 'autre'
    }

    export enum Experience {
      moinsdUnAn = '1',
      entreUnEtTroisAns = '2',
      plusDeTroisAns = '3'
    }

    export enum Duree {
      tempsPlein = '1',
      tempsPartiel = '2'
    }
  }

  export namespace Immersion {
    export enum MethodeDeContact {
      INCONNU = 'INCONNU',
      EMAIL = 'EMAIL',
      TELEPHONE = 'TELEPHONE',
      PRESENTIEL = 'PRESENTIEL'
    }
    export enum ImmersionModeDistanciel {
      FULL_REMOTE = 'FULL_REMOTE',
      HYBRID = 'HYBRID',
      ON_SITE = 'ON_SITE'
    }
    export enum ImmersionAccessibleTravailleurHandicape {
      YES_FT_CERTIFIED = 'yes-ft-certified',
      YES_DECLARED_ONLY = 'yes-declared-only',
      NO = 'no'
    }
  }

  export namespace Engagement {
    export enum TypeMission {
      SERVICE_CIVIQUE = 'service_civique',
      BENEVOLAT = 'benevolat',
      VOLONTARIAT_SAPEURS_POMPIERS = 'volontariat_sapeurs_pompiers',
      VOLONTARIAT_RESERVE_OPERATIONNELLE = 'volontariat_reserve_operationnelle'
    }

    const TYPES_API_ENGAGEMENT: Record<TypeMission, string> = {
      [TypeMission.SERVICE_CIVIQUE]: 'volontariat_service_civique',
      [TypeMission.BENEVOLAT]: 'benevolat',
      [TypeMission.VOLONTARIAT_SAPEURS_POMPIERS]:
        'volontariat_sapeurs_pompiers',
      [TypeMission.VOLONTARIAT_RESERVE_OPERATIONNELLE]:
        'volontariat_reserve_operationnelle'
    }

    export function versTypeApiEngagement(typeMission: TypeMission): string {
      return TYPES_API_ENGAGEMENT[typeMission]
    }

    export function versTypesMission(
      typeMission: TypeMission | TypeMission[] | undefined
    ): TypeMission[] {
      if (!typeMission) return [TypeMission.SERVICE_CIVIQUE]
      const types = Array.isArray(typeMission) ? typeMission : [typeMission]
      return types.length ? types : [TypeMission.SERVICE_CIVIQUE]
    }

    export function depuisTypeApiEngagement(
      type: string | undefined
    ): TypeMission | undefined {
      return Object.values(TypeMission).find(
        typeMission => TYPES_API_ENGAGEMENT[typeMission] === type
      )
    }
  }

  export namespace ServiceCivique {
    export enum Domaine {
      environnement = 'environnement',
      'solidarite-insertion' = 'solidarite-insertion',
      'prevention-protection' = 'prevention-protection',
      sante = 'sante',
      'culture-loisirs' = 'culture-loisirs',
      education = 'education',
      emploi = 'emploi',
      sport = 'sport',
      humanitaire = 'humanitaire',
      animaux = 'animaux',
      'vivre-ensemble' = 'vivre-ensemble',
      autre = 'autre'
    }
  }
}
