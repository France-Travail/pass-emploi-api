import { Exploration } from '../../../domain/orientation/exploration'
import {
  libelleDeLaPastille,
  Pastilles
} from '../../../domain/orientation/pastilles'
import { ReferentielRome } from '../../../domain/orientation/referentiel-rome'
import {
  ExplorationOrientationQueryModel,
  PastilleOrientationQueryModel,
  PropositionOrientationQueryModel,
  QuestionOrientationQueryModel
} from '../query-models/orientation.query-model'

const URL_FICHE_METIERSCOPE =
  'https://candidat.francetravail.fr/metierscope/fiche-metier/'

export function toQuestionOrientationQueryModel(
  question: Pastilles.Question
): QuestionOrientationQueryModel {
  return {
    code: question.code,
    titre: question.titre,
    pastilles: question.pastilles.map(({ codeCentreInteret, libelle }) => ({
      codeCentreInteret,
      libelle
    }))
  }
}

export function toExplorationOrientationQueryModel(
  exploration: Exploration,
  fiches: ReferentielRome.FicheMetier[]
): ExplorationOrientationQueryModel {
  const fichesParCodeRome = new Map(
    fiches.map(fiche => [fiche.codeRome, fiche])
  )

  return {
    id: exploration.id,
    propositions: exploration.propositions.map(proposition =>
      toPropositionQueryModel(
        proposition,
        fichesParCodeRome.get(proposition.codeRome)!
      )
    )
  }
}

export function toMetiersOrientationQueryModel(
  propositions: Exploration.Proposition[],
  fiches: ReferentielRome.FicheMetier[]
): PropositionOrientationQueryModel[] {
  const fichesParCodeRome = new Map(
    fiches.map(fiche => [fiche.codeRome, fiche])
  )

  return propositions.flatMap(proposition => {
    const fiche = fichesParCodeRome.get(proposition.codeRome)
    return fiche ? [toPropositionQueryModel(proposition, fiche)] : []
  })
}

function toPropositionQueryModel(
  proposition: Exploration.Proposition,
  fiche: ReferentielRome.FicheMetier
): PropositionOrientationQueryModel {
  return {
    id: proposition.id,
    ordre: proposition.ordre,
    codeRome: proposition.codeRome,
    libelle: fiche.libelle,
    definition: fiche.definition,
    accesEmploi: fiche.accesEmploi,
    contextesTravail: fiche.contextesTravail.map(({ categorie, libelle }) => ({
      categorie,
      libelle
    })),
    raisons: proposition.raisons.map(toRaison),
    lienMetierScope:
      URL_FICHE_METIERSCOPE + encodeURIComponent(proposition.codeRome)
  }
}

function toRaison(codeCentreInteret: string): PastilleOrientationQueryModel {
  return {
    codeCentreInteret,
    libelle: libelleDeLaPastille(codeCentreInteret)!
  }
}
