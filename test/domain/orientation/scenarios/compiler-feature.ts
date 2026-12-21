import {
  AstBuilder,
  GherkinClassicTokenMatcher,
  Parser
} from '@cucumber/gherkin'
import {
  GherkinDocument,
  IdGenerator,
  Scenario,
  Step
} from '@cucumber/messages'
import {
  CATALOGUE_PHRASES,
  ConstructionScenario,
  PHRASE_EXPLORATION
} from './catalogue-phrases'
import { proposerProches } from './proximite'
import { ReferentielRome } from './referentiel-rome'
import { ScenarioOrientation } from './scenario-orientation'

export interface FeatureCompilee {
  nom: string
  scenarios: ScenarioOrientation[]
}

export function compilerFeature(
  source: string,
  fichier: string,
  referentiel: ReferentielRome
): FeatureCompilee {
  const document = parser(source, fichier)
  const enfants = document.feature?.children ?? []

  const scenarios = enfants.map(enfant => {
    if (!enfant.scenario) {
      throw erreur(
        fichier,
        document.feature?.location.line,
        'seuls les scénarios sont pris en charge (ni contexte, ni règle)'
      )
    }
    return compilerScenario(enfant.scenario, fichier, referentiel)
  })

  return { nom: document.feature?.name ?? fichier, scenarios }
}

function parser(source: string, fichier: string): GherkinDocument {
  try {
    return new Parser(
      new AstBuilder(IdGenerator.uuid()),
      new GherkinClassicTokenMatcher()
    ).parse(source)
  } catch (e) {
    throw new Error(`${fichier} — ${(e as Error).message}`)
  }
}

function compilerScenario(
  scenario: Scenario,
  fichier: string,
  referentiel: ReferentielRome
): ScenarioOrientation {
  if (scenario.examples.length > 0) {
    throw erreur(
      fichier,
      scenario.location.line,
      'les plans de scénario ne sont pas pris en charge : un scénario décrit un jeune'
    )
  }

  const construction = new ConstructionScenario()
  scenario.steps.forEach(step =>
    appliquerEtape(step, construction, fichier, referentiel)
  )

  if (!construction.explorationDeclaree) {
    throw erreur(
      fichier,
      scenario.location.line,
      `l'étape « Quand ${PHRASE_EXPLORATION} » est obligatoire`
    )
  }

  return {
    nom: scenario.name,
    profil: construction.profil,
    attendus: construction.attendus
  }
}

function appliquerEtape(
  step: Step,
  construction: ConstructionScenario,
  fichier: string,
  referentiel: ReferentielRome
): void {
  const texte = normaliserPhrase(step.text)
  const phrase = CATALOGUE_PHRASES.find(({ motif }) => motif.test(texte))
  const ligne = step.location.line

  if (!phrase) {
    throw erreur(fichier, ligne, phraseInconnue(step.text))
  }

  const tableau = step.dataTable?.rows.map(row => row.cells[0].value) ?? []
  if (phrase.attendUnTableau && tableau.length === 0) {
    throw erreur(fichier, ligne, 'un tableau est attendu sous cette phrase')
  }
  if (!phrase.attendUnTableau && step.dataTable) {
    throw erreur(fichier, ligne, "cette phrase n'accepte pas de tableau")
  }
  if (step.dataTable?.rows.some(row => row.cells.length !== 1)) {
    throw erreur(fichier, ligne, "le tableau n'a qu'une seule colonne")
  }

  const valeurs = (texte.match(phrase.motif) ?? []).slice(1)
  if (!phrase.prolongeLaRegle) construction.regleCourante = undefined

  try {
    phrase.appliquer(construction, valeurs, tableau, referentiel)
  } catch (e) {
    throw erreur(fichier, ligne, (e as Error).message)
  }
}

function normaliserPhrase(texte: string): string {
  return texte
    .replace(/[’‘]/g, "'")
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function phraseInconnue(texteOriginal: string): string {
  const modeles = CATALOGUE_PHRASES.map(({ modele }) => modele)
  const saisie = normaliserPhrase(texteOriginal).replace(/«[^»]*»/g, '« … »')
  const proches = proposerProches(saisie, modeles)

  return proches.length > 0
    ? `Phrase inconnue « ${texteOriginal} ». Vouliez-vous dire : ${proches.map(p => `« ${p} »`).join(', ')} ?`
    : `Phrase inconnue « ${texteOriginal} ». Phrases connues : ${modeles.map(m => `« ${m} »`).join(', ')}`
}

function erreur(
  fichier: string,
  ligne: number | undefined,
  detail: string
): Error {
  return new Error(`${fichier}:${ligne} — ${detail}`)
}
