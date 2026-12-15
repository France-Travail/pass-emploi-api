import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  IsArray,
  IsOptional,
  IsString,
  Matches,
  ValidateIf
} from 'class-validator'
import { Transform } from 'class-transformer'
import { transformStringToArray } from './utils/transformers'

export class TeleverserFichierPayload {
  @ApiPropertyOptional()
  @ValidateIf(payload => !Boolean(payload.listesDeDiffusionIds))
  @Transform(params => transformStringToArray(params, 'jeunesIds'))
  @IsArray()
  jeunesIds?: string[]

  @ApiPropertyOptional()
  @ValidateIf(payload => !Boolean(payload.jeunesIds))
  @Transform(params => transformStringToArray(params, 'listesDeDiffusionIds'))
  @IsArray()
  listesDeDiffusionIds?: string[]

  @ApiProperty({ type: 'string', format: 'binary' })
  fichier: Express.Multer.File

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  nom?: string

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^[A-Za-z0-9_-]{1,64}$/)
  idMessage?: string
}
