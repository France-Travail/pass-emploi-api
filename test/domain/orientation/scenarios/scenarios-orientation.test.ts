import { readdirSync, readFileSync } from 'fs'
import { join } from 'path'
import { FeatureCompilee, compilerFeature } from './compiler-feature'
import { ReferentielRome } from './referentiel-rome'

const EN_ATTENTE_DE_L_ALGO =
  "en attente de l'algo d'orientation : l'étape « Quand » n'est pas exécutable"

const referentiel = ReferentielRome.charger()

const fichiersFeature = readdirSync(__dirname)
  .filter(fichier => fichier.endsWith('.feature'))
  .sort()

fichiersFeature.forEach(fichier => {
  const compilation = compiler(fichier)
  const nom = 'feature' in compilation ? compilation.feature.nom : fichier

  describe(nom, () => {
    it('ses phrases et ses intitulés sont tous reconnus', () => {
      if ('erreur' in compilation) throw compilation.erreur
    })

    if ('feature' in compilation) {
      compilation.feature.scenarios.forEach(scenario => {
        it(`${scenario.nom} [${EN_ATTENTE_DE_L_ALGO}]`)
      })
    }
  })
})

function compiler(
  fichier: string
): { feature: FeatureCompilee } | { erreur: Error } {
  const source = readFileSync(join(__dirname, fichier), 'utf-8')
  try {
    return { feature: compilerFeature(source, fichier, referentiel) }
  } catch (e) {
    return { erreur: e as Error }
  }
}
