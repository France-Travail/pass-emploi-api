const NOMBRE_MAX_SUGGESTIONS = 3
const RECOUVREMENT_MIN = 0.5
const DISTANCE_MAX_RELATIVE = 0.25
const LONGUEUR_MIN_MOT = 3

export function normaliser(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function proposerProches(saisie: string, candidats: string[]): string[] {
  const saisieNormalisee = normaliser(saisie)
  const motsSaisie = extraireMots(saisieNormalisee)

  return candidats
    .map(candidat => {
      const candidatNormalise = normaliser(candidat)
      return {
        candidat,
        recouvrement: recouvrement(motsSaisie, extraireMots(candidatNormalise)),
        distance: distanceDeLevenshtein(saisieNormalisee, candidatNormalise),
        longueur: Math.max(saisieNormalisee.length, candidatNormalise.length)
      }
    })
    .filter(
      ({ recouvrement, distance, longueur }) =>
        recouvrement >= RECOUVREMENT_MIN ||
        distance <= longueur * DISTANCE_MAX_RELATIVE
    )
    .sort((a, b) => b.recouvrement - a.recouvrement || a.distance - b.distance)
    .slice(0, NOMBRE_MAX_SUGGESTIONS)
    .map(({ candidat }) => candidat)
}

function extraireMots(texte: string): Set<string> {
  return new Set(
    texte.split(/[^a-z0-9]+/).filter(mot => mot.length >= LONGUEUR_MIN_MOT)
  )
}

function recouvrement(a: Set<string>, b: Set<string>): number {
  const tailleMin = Math.min(a.size, b.size)
  if (tailleMin === 0) return 0
  const communs = [...a].filter(mot => b.has(mot)).length
  return communs / tailleMin
}

function distanceDeLevenshtein(a: string, b: string): number {
  let precedente = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const courante = [i]
    for (let j = 1; j <= b.length; j++) {
      const coutSubstitution = a[i - 1] === b[j - 1] ? 0 : 1
      courante[j] = Math.min(
        precedente[j] + 1,
        courante[j - 1] + 1,
        precedente[j - 1] + coutSubstitution
      )
    }
    precedente = courante
  }
  return precedente[b.length]
}
