import { Injectable } from '@nestjs/common'
import { randomInt } from 'node:crypto'
import { DecisionOrientation } from './decision-orientation'
import type { Exploration } from './exploration'
import { ReferentielRome } from './referentiel-rome'

export const AlgoOrientationToken = 'AlgoOrientationToken'

export interface AlgoOrientation {
  readonly version: string
  proposer(
    demande: AlgoOrientation.Demande,
    fiches: ReferentielRome.FicheCandidate[]
  ): AlgoOrientation.Proposition[]
  retenir(propositions: Exploration.Proposition[]): Exploration.Proposition[]
}

export namespace AlgoOrientation {
  export interface Demande {
    codesCentreInteret: string[]
  }

  export interface Proposition {
    fiche: ReferentielRome.FicheCandidate
    raisons: string[]
  }
}

@Injectable()
export class AlgoOrientationV0 implements AlgoOrientation {
  static readonly NB_PROPOSITIONS = 10
  static readonly NB_METIERS_RETENUS = 3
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

    return tirerSansRemise(fichesLiees, AlgoOrientationV0.NB_PROPOSITIONS)
  }

  retenir(propositions: Exploration.Proposition[]): Exploration.Proposition[] {
    return propositions
      .filter(({ decision }) => decision === DecisionOrientation.AIME)
      .sort((a, b) => a.ordre - b.ordre)
      .slice(0, AlgoOrientationV0.NB_METIERS_RETENUS)
  }
}

function tirerSansRemise<T>(elements: T[], nombre: number): T[] {
  const melange = [...elements]
  const nombreTire = Math.min(nombre, melange.length)
  for (let i = 0; i < nombreTire; i++) {
    const j = randomInt(i, melange.length)
    ;[melange[i], melange[j]] = [melange[j], melange[i]]
  }
  return melange.slice(0, nombreTire)
}
