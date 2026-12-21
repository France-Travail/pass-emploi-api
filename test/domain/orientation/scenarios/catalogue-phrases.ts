import { ReferentielRome } from './referentiel-rome'
import {
  Attendu,
  Cible,
  Decision,
  Portee,
  ProfilJeune,
  RegleConditionnelle,
  Verdict,
  profilVide
} from './scenario-orientation'

export class ConstructionScenario {
  readonly profil: ProfilJeune = profilVide()
  readonly attendus: Attendu[] = []
  regleCourante?: RegleConditionnelle
  explorationDeclaree = false
}

type Appliquer = (
  construction: ConstructionScenario,
  valeurs: string[],
  tableau: string[],
  referentiel: ReferentielRome
) => void

export interface Phrase {
  modele: string
  motif: RegExp
  attendUnTableau: boolean
  prolongeLaRegle: boolean
  appliquer: Appliquer
}

const MARQUEUR_INTITULE = '« … »'
const MARQUEUR_NOMBRE = '<N>'

export const PHRASE_EXPLORATION = "il fait son exploration jusqu'au résultat"

function phrase(
  modele: string,
  appliquer: Appliquer,
  options: { prolongeLaRegle?: boolean } = {}
): Phrase {
  const motif = modele
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/« … »/g, '« (.+?) »')
    .replace(/<N>/g, '(\\d+)')

  return {
    modele,
    motif: new RegExp(`^${motif}$`, 'i'),
    attendUnTableau: modele.endsWith(' :'),
    prolongeLaRegle: options.prolongeLaRegle ?? false,
    appliquer
  }
}

function cibleFiches(codes: string[]): Cible {
  return { portee: 'FICHE', codes }
}

function verdict(portee: Portee, codes: string[], decision: Decision): Verdict {
  return { cible: { portee, codes }, decision }
}

function codesDesFichesAvecDecision(
  verdicts: Verdict[],
  decision: Decision
): string[] {
  return verdicts
    .filter(v => v.cible.portee === 'FICHE' && v.decision === decision)
    .flatMap(v => v.cible.codes)
}

export const CATALOGUE_PHRASES: Phrase[] = [
  phrase(
    `un jeune qui choisit la pastille ${MARQUEUR_INTITULE}`,
    (c, [libelle], _tableau, referentiel) => {
      c.profil.pastilles.push(referentiel.pastille(libelle))
    }
  ),
  phrase(
    `qui est intéressé par le domaine ${MARQUEUR_INTITULE}`,
    (c, [libelle], _tableau, referentiel) => {
      c.profil.verdicts.push(
        verdict('DOMAINE', [referentiel.domaine(libelle)], 'INTERESSE')
      )
    }
  ),
  phrase(
    `qui n'est pas intéressé par le domaine ${MARQUEUR_INTITULE}`,
    (c, [libelle], _tableau, referentiel) => {
      c.profil.verdicts.push(
        verdict('DOMAINE', [referentiel.domaine(libelle)], 'PAS_INTERESSE')
      )
    }
  ),
  phrase(
    `qui est intéressé par la fiche ${MARQUEUR_INTITULE}`,
    (c, [libelle], _tableau, referentiel) => {
      c.profil.verdicts.push(
        verdict('FICHE', [referentiel.fiche(libelle)], 'INTERESSE')
      )
    }
  ),
  phrase(
    `qui n'est pas intéressé par la fiche ${MARQUEUR_INTITULE}`,
    (c, [libelle], _tableau, referentiel) => {
      c.profil.verdicts.push(
        verdict('FICHE', [referentiel.fiche(libelle)], 'PAS_INTERESSE')
      )
    }
  ),
  phrase(
    `qui, dès qu'il a vu ${MARQUEUR_INTITULE}, devient intéressé par les fiches :`,
    (c, [declencheur], tableau, referentiel) => {
      const regle: RegleConditionnelle = {
        conditionA_VU: referentiel.fiche(declencheur),
        verdicts: [
          verdict(
            'FICHE',
            tableau.map(libelle => referentiel.fiche(libelle)),
            'INTERESSE'
          )
        ]
      }
      c.profil.regles.push(regle)
      c.regleCourante = regle
    },
    { prolongeLaRegle: true }
  ),
  phrase(
    'qui reste pas intéressé par les fiches :',
    (c, _valeurs, tableau, referentiel) => {
      if (!c.regleCourante) {
        throw new Error(
          "« reste pas intéressé » doit suivre immédiatement une phrase « dès qu'il a vu … »"
        )
      }
      c.regleCourante.verdicts.push(
        verdict(
          'FICHE',
          tableau.map(libelle => referentiel.fiche(libelle)),
          'PAS_INTERESSE'
        )
      )
    },
    { prolongeLaRegle: true }
  ),
  phrase(PHRASE_EXPLORATION, c => {
    c.explorationDeclaree = true
  }),
  phrase(
    'son top 3 contient au moins une fiche parmi :',
    (c, _valeurs, tableau, referentiel) => {
      c.attendus.push({
        type: 'DANS_TOP3',
        cible: cibleFiches(tableau.map(libelle => referentiel.fiche(libelle)))
      })
    }
  ),
  phrase(
    `son top 3 ne contient aucune fiche du domaine ${MARQUEUR_INTITULE}`,
    (c, [libelle], _tableau, referentiel) => {
      c.attendus.push({
        type: 'JAMAIS_DANS_TOP3',
        cible: { portee: 'DOMAINE', codes: [referentiel.domaine(libelle)] }
      })
    }
  ),
  phrase(
    'son top 3 ne contient aucune des fiches où il est resté pas intéressé',
    c => {
      const codes = c.profil.regles.flatMap(regle =>
        codesDesFichesAvecDecision(regle.verdicts, 'PAS_INTERESSE')
      )
      if (codes.length === 0) {
        throw new Error(
          "aucune fiche « reste pas intéressé » n'a été déclarée plus haut"
        )
      }
      c.attendus.push({ type: 'JAMAIS_DANS_TOP3', cible: cibleFiches(codes) })
    }
  ),
  phrase(
    `une fiche parmi les suivantes lui est proposée dans les ${MARQUEUR_NOMBRE} premières cartes :`,
    (c, [nombreDeCartes], tableau, referentiel) => {
      c.attendus.push({
        type: 'APPARAIT_AVANT',
        cible: cibleFiches(tableau.map(libelle => referentiel.fiche(libelle))),
        nombreDeCartes: Number(nombreDeCartes)
      })
    }
  ),
  phrase(
    `s'il a vu ${MARQUEUR_INTITULE}, son top 3 contient au moins une fiche où il est devenu intéressé`,
    (c, [declencheur], _tableau, referentiel) => {
      const code = referentiel.fiche(declencheur)
      const regle = c.profil.regles.find(r => r.conditionA_VU === code)
      if (!regle) {
        throw new Error(
          `aucune règle « dès qu'il a vu ${declencheur} » n'a été déclarée plus haut`
        )
      }
      c.attendus.push({
        type: 'DANS_TOP3',
        siVu: code,
        cible: cibleFiches(
          codesDesFichesAvecDecision(regle.verdicts, 'INTERESSE')
        )
      })
    }
  )
]
