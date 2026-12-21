export const DECISIONS = ['INTERESSE', 'PAS_INTERESSE'] as const
export type Decision = (typeof DECISIONS)[number]

export const PORTEES = ['FICHE', 'DOMAINE'] as const
export type Portee = (typeof PORTEES)[number]

export interface Cible {
  portee: Portee
  codes: string[]
}

export interface Verdict {
  cible: Cible
  decision: Decision
}

export interface RegleConditionnelle {
  conditionA_VU: string
  verdicts: Verdict[]
}

export interface ProfilJeune {
  pastilles: string[]
  verdicts: Verdict[]
  regles: RegleConditionnelle[]
}

interface AttenduSousCondition {
  siVu?: string
}

export interface AttenduDansTop3 extends AttenduSousCondition {
  type: 'DANS_TOP3'
  cible: Cible
}

export interface AttenduJamaisDansTop3 extends AttenduSousCondition {
  type: 'JAMAIS_DANS_TOP3'
  cible: Cible
}

export interface AttenduApparaitAvant extends AttenduSousCondition {
  type: 'APPARAIT_AVANT'
  cible: Cible
  nombreDeCartes: number
}

export type Attendu =
  AttenduDansTop3 | AttenduJamaisDansTop3 | AttenduApparaitAvant

export interface ScenarioOrientation {
  nom: string
  profil: ProfilJeune
  attendus: Attendu[]
}

export function profilVide(): ProfilJeune {
  return { pastilles: [], verdicts: [], regles: [] }
}
