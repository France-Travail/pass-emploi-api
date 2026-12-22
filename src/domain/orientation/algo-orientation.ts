import { Injectable } from '@nestjs/common'
import { ReferentielRome } from './referentiel-rome'

export const AlgoOrientationToken = 'AlgoOrientationToken'

export interface AlgoOrientation {
  readonly version: string
  proposer(
    demande: AlgoOrientation.Demande,
    fiches: ReferentielRome.FicheCandidate[]
  ): AlgoOrientation.Proposition[]
}

export namespace AlgoOrientation {
  export interface Demande {
    codesCentreInteret: string[]
    graine: number
  }

  export interface Proposition {
    fiche: ReferentielRome.FicheCandidate
    raisons: string[]
  }
}

@Injectable()
export class AlgoOrientationV0 implements AlgoOrientation {
  static readonly NB_PROPOSITIONS = 10
  readonly version = 'v0'

  proposer(
    demande: AlgoOrientation.Demande,
    fiches: ReferentielRome.FicheCandidate[]
  ): AlgoOrientation.Proposition[] {
    const codesChoisis = new Set(demande.codesCentreInteret)
    const fichesLiees = fiches
      .map(fiche => ({
        fiche,
        raisons: fiche.codesCentreInteret.filter(code => codesChoisis.has(code))
      }))
      .filter(proposition => proposition.raisons.length > 0)
      // Trier avant de tirer : la base ne garantit pas l'ordre des lignes, et
      // la même graine doit rejouer le même tirage
      .sort((a, b) => a.fiche.codeRome.localeCompare(b.fiche.codeRome))

    return tirerSansRemise(
      fichesLiees,
      AlgoOrientationV0.NB_PROPOSITIONS,
      demande.graine
    )
  }
}

function tirerSansRemise<T>(
  elements: T[],
  nombre: number,
  graine: number
): T[] {
  const aleatoire = mulberry32(graine)
  const melange = [...elements]
  const nombreTire = Math.min(nombre, melange.length)
  for (let i = 0; i < nombreTire; i++) {
    const j = i + Math.floor(aleatoire() * (melange.length - i))
    ;[melange[i], melange[j]] = [melange[j], melange[i]]
  }
  return melange.slice(0, nombreTire)
}

// Pas Math.random : la graine enregistrée doit rejouer exactement le même tirage
function mulberry32(graine: number): () => number {
  let etat = graine >>> 0
  return () => {
    etat = (etat + 0x6d2b79f5) >>> 0
    let t = etat
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
