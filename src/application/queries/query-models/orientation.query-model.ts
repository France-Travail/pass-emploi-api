import { ApiProperty } from '@nestjs/swagger'

export class PastilleOrientationQueryModel {
  @ApiProperty()
  codeCentreInteret: string

  @ApiProperty()
  libelle: string
}

export class QuestionOrientationQueryModel {
  @ApiProperty()
  code: string

  @ApiProperty()
  titre: string

  @ApiProperty({ type: PastilleOrientationQueryModel, isArray: true })
  pastilles: PastilleOrientationQueryModel[]
}

export class QuestionsOrientationQueryModel {
  @ApiProperty({
    description:
      'Nombre minimal de pastilles à choisir, toutes questions confondues, pour lancer une exploration'
  })
  nbMinimumChoix: number

  @ApiProperty({ type: QuestionOrientationQueryModel, isArray: true })
  questions: QuestionOrientationQueryModel[]
}

export class ContexteTravailQueryModel {
  @ApiProperty({
    description:
      'Catégorie ROME, par exemple HORAIRE_ET_DUREE_TRAVAIL. De nouvelles valeurs peuvent apparaître : une valeur inconnue doit être ignorée'
  })
  categorie: string

  @ApiProperty()
  libelle: string
}

export class PropositionOrientationQueryModel {
  @ApiProperty()
  id: string

  @ApiProperty({ description: 'Rang de la carte, à partir de 1' })
  ordre: number

  @ApiProperty()
  codeRome: string

  @ApiProperty()
  libelle: string

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Texte ROME brut : une accroche, puis une activité par ligne'
  })
  definition: string | null

  @ApiProperty({ type: String, nullable: true, description: 'Texte ROME brut' })
  accesEmploi: string | null

  @ApiProperty({ type: ContexteTravailQueryModel, isArray: true })
  contextesTravail: ContexteTravailQueryModel[]

  @ApiProperty({
    type: PastilleOrientationQueryModel,
    isArray: true,
    description: 'Pastilles choisies par le jeune qui ont amené ce métier'
  })
  raisons: PastilleOrientationQueryModel[]

  @ApiProperty()
  lienMetierScope: string
}

export class ExplorationOrientationQueryModel {
  @ApiProperty()
  id: string

  @ApiProperty({
    type: PropositionOrientationQueryModel,
    isArray: true,
    description:
      "Cartes à présenter dans l'ordre. Leur nombre n'est pas fixe, et peut être nul"
  })
  propositions: PropositionOrientationQueryModel[]
}

export class ResultatExplorationOrientationQueryModel {
  @ApiProperty({
    type: PropositionOrientationQueryModel,
    isArray: true,
    description:
      "Métiers retenus à la fin de l'exploration, dans l'ordre des cartes. Peut être vide"
  })
  metiers: PropositionOrientationQueryModel[]
}

export class DecisionPropositionOrientationQueryModel {
  @ApiProperty({
    type: ResultatExplorationOrientationQueryModel,
    nullable: true,
    description:
      "Présent quand la décision a terminé l'exploration (ou que celle-ci l'était déjà), nul sinon"
  })
  resultat: ResultatExplorationOrientationQueryModel | null
}

export class MetiersFavorisOrientationQueryModel {
  @ApiProperty({
    type: PropositionOrientationQueryModel,
    isArray: true,
    description:
      "Métiers retenus à la fin de la dernière exploration terminée, moins ceux retirés, dans l'ordre des cartes"
  })
  metiers: PropositionOrientationQueryModel[]
}
