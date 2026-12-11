import { ApiProperty } from '@nestjs/swagger'

export enum TypeEvenementEnConflit {
  SESSION_MILO = 'SESSION_MILO',
  RENDEZ_VOUS = 'RENDEZ_VOUS',
  ANIMATION_COLLECTIVE = 'ANIMATION_COLLECTIVE'
}

export class EvenementEnConflitQueryModel {
  @ApiProperty()
  id: string

  @ApiProperty()
  titre: string

  @ApiProperty({ enum: TypeEvenementEnConflit })
  type: TypeEvenementEnConflit

  @ApiProperty()
  dateHeureDebut: string

  @ApiProperty()
  dateHeureFin: string
}

export class JeuneEnConflitQueryModel {
  @ApiProperty()
  id: string

  @ApiProperty()
  nom: string

  @ApiProperty()
  prenom: string
}

export class ConflitInscriptionQueryModel {
  @ApiProperty({ type: JeuneEnConflitQueryModel })
  jeune: JeuneEnConflitQueryModel

  @ApiProperty({ type: EvenementEnConflitQueryModel, isArray: true })
  evenements: EvenementEnConflitQueryModel[]
}

export class ResultatInscriptionsSessionQueryModel {
  @ApiProperty({
    type: ConflitInscriptionQueryModel,
    isArray: true,
    description:
      'Jeunes non inscrits car déjà inscrits à un événement à la même heure de début ; les autres modifications sont enregistrées'
  })
  conflits: ConflitInscriptionQueryModel[]
}
