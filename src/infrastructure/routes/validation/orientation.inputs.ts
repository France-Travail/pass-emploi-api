import { ApiProperty } from '@nestjs/swagger'
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsNotEmpty,
  IsString
} from 'class-validator'
import { Exploration } from '../../../domain/orientation/exploration'
import { CODES_CENTRES_INTERET_DES_PASTILLES } from '../../../domain/orientation/pastilles'

export class CreerExplorationOrientationPayload {
  @ApiProperty({ type: String, isArray: true })
  @IsArray()
  @ArrayMaxSize(CODES_CENTRES_INTERET_DES_PASTILLES.length)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  codesCentreInteret: string[]
}

export class DeciderPropositionOrientationPayload {
  @ApiProperty({ enum: Exploration.Decision })
  @IsEnum(Exploration.Decision)
  decision: Exploration.Decision
}
