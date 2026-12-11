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
