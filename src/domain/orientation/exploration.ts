import { Inject, Injectable } from '@nestjs/common'
import { DateTime } from 'luxon'
import { randomInt } from 'node:crypto'
import {
  MauvaiseCommandeError,
  NonTrouveError
} from '../../building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  Result,
  success
} from '../../building-blocks/types/result'
import { DateService } from '../../utils/date-service'
import { IdService } from '../../utils/id-service'
import { Profil } from '../profil'
import { AlgoOrientation, AlgoOrientationToken } from './algo-orientation'
import { CODES_CENTRES_INTERET_DES_PASTILLES } from './pastilles'
import { ReferentielRome } from './referentiel-rome'

export const ExplorationRepositoryToken = 'ExplorationRepositoryToken'

export interface Exploration {
  id: string
  idJeune: string
  profil: Profil
  versionAlgo: string
  graine: number
  nbCandidates: number
  entrees: Exploration.Entrees
  dateCreation: DateTime
  propositions: Exploration.Proposition[]
}

export namespace Exploration {
  export const NB_MIN_CENTRES_INTERET = 3

  export enum Decision {
    AIME = 'AIME',
    PASSE = 'PASSE'
  }

  export interface Entrees {
    codesCentreInteret: string[]
  }

  export interface Proposition {
    id: string
    ordre: number
    codeRome: string
    dateMajFiche: DateTime
    raisons: string[]
    decision?: Decision
    dateDecision?: DateTime
  }

  export interface Repository {
    save(exploration: Exploration): Promise<void>

    recupererDuJeune(
      idExploration: string,
      idJeune: string
    ): Promise<Exploration | undefined>

    sauvegarderDecision(proposition: Proposition): Promise<void>

    rattacherAuJeune(idInvite: string, idJeune: string): Promise<void>
  }

  export function validerEntrees(entrees: Entrees): Result {
    const codes = entrees.codesCentreInteret
    if (codes.length < NB_MIN_CENTRES_INTERET) {
      return failure(
        new MauvaiseCommandeError(
          `Il faut au moins ${NB_MIN_CENTRES_INTERET} centres d'intérêt`
        )
      )
    }
    if (new Set(codes).size !== codes.length) {
      return failure(
        new MauvaiseCommandeError("Un centre d'intérêt est choisi deux fois")
      )
    }
    const codeInconnu = codes.find(
      code => !CODES_CENTRES_INTERET_DES_PASTILLES.includes(code)
    )
    if (codeInconnu !== undefined) {
      return failure(
        new MauvaiseCommandeError(`Centre d'intérêt inconnu : ${codeInconnu}`)
      )
    }
    return emptySuccess()
  }

  export function decider(
    exploration: Exploration,
    idProposition: string,
    decision: Decision,
    maintenant: DateTime
  ): Result<Proposition> {
    const proposition = exploration.propositions.find(
      ({ id }) => id === idProposition
    )
    if (!proposition) {
      return failure(new NonTrouveError('Proposition', idProposition))
    }
    if (proposition.decision === decision) return success(proposition)

    return success({ ...proposition, decision, dateDecision: maintenant })
  }

  @Injectable()
  export class Factory {
    constructor(
      private readonly idService: IdService,
      private readonly dateService: DateService,
      @Inject(AlgoOrientationToken)
      private readonly algo: AlgoOrientation
    ) {}

    creer(
      idJeune: string,
      profil: Profil,
      entrees: Entrees,
      fichesCandidates: ReferentielRome.FicheCandidate[]
    ): Exploration {
      const graine = randomInt(2 ** 31)
      const datesMajParCodeRome = new Map(
        fichesCandidates.map(fiche => [fiche.codeRome, fiche.dateMaj])
      )
      const propositionsDeLAlgo = this.algo.proposer(
        { codesCentreInteret: entrees.codesCentreInteret, graine },
        fichesCandidates
      )

      return {
        id: this.idService.uuid(),
        idJeune,
        profil,
        versionAlgo: this.algo.version,
        graine,
        nbCandidates: fichesCandidates.length,
        entrees,
        dateCreation: this.dateService.now(),
        propositions: propositionsDeLAlgo.map((proposition, index) => ({
          id: this.idService.uuid(),
          ordre: index + 1,
          codeRome: proposition.codeRome,
          dateMajFiche: datesMajParCodeRome.get(proposition.codeRome)!,
          raisons: proposition.raisons
        }))
      }
    }
  }
}
