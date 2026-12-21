import { readFileSync } from 'fs'
import { join } from 'path'
import { normaliser, proposerProches } from './proximite'

interface Entree {
  code: string
  libelle: string
}

interface DonneesReferentiel {
  fiches: Entree[]
  domaines: Entree[]
  pastilles: Entree[]
}

const DOSSIER_FIXTURES = join(__dirname, '../../../fixtures/orientation')

function lire(fichier: string): Entree[] {
  return JSON.parse(readFileSync(join(DOSSIER_FIXTURES, fichier), 'utf-8'))
}

export class ReferentielRome {
  constructor(private readonly donnees: DonneesReferentiel) {}

  static charger(): ReferentielRome {
    return new ReferentielRome({
      fiches: lire('referentiel-rome-recette-2026-12-21.json'),
      domaines: lire('grands-domaines.json'),
      pastilles: lire('centres-interet-connus.json')
    })
  }

  fiche(libelle: string): string {
    return this.chercher('Fiche', libelle, this.donnees.fiches, false)
  }

  domaine(libelle: string): string {
    return this.chercher('Domaine', libelle, this.donnees.domaines, true)
  }

  pastille(libelle: string): string {
    return this.chercher('Pastille', libelle, this.donnees.pastilles, true)
  }

  private chercher(
    nature: string,
    libelle: string,
    entrees: Entree[],
    listerToutSiAucuneSuggestion: boolean
  ): string {
    const libelleNormalise = normaliser(libelle)
    const correspondances = entrees.filter(
      entree => normaliser(entree.libelle) === libelleNormalise
    )

    if (correspondances.length === 1) return correspondances[0].code
    if (correspondances.length > 1) {
      const codes = correspondances.map(({ code }) => code).join(', ')
      throw new Error(`${nature} « ${libelle} » ambiguë (codes ${codes})`)
    }

    const libelles = entrees.map(({ libelle }) => libelle)
    const suggestions = proposerProches(libelle, libelles)
    const propositions =
      suggestions.length === 0 && listerToutSiAucuneSuggestion
        ? libelles
        : suggestions
    const vouliezVousDire =
      propositions.length > 0
        ? ` Vouliez-vous dire : ${propositions.map(p => `« ${p} »`).join(', ')} ?`
        : ''
    throw new Error(`${nature} « ${libelle} » inconnue.${vouliezVousDire}`)
  }
}
