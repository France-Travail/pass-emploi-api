import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString
} from 'class-validator'
import { Action } from '../../../domain/action'

export class CreerActionPayload {
  @IsString()
  @IsNotEmpty()
  contenu: string

  @IsOptional()
  @IsString()
  description?: string

  @IsDateString()
  dateEcheance: string
}

export class ModifierActionPayload {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  contenu?: string

  @IsOptional()
  @IsString()
  description?: string

  @IsOptional()
  @IsEnum(Action.Statut)
  statut?: Action.Statut

  @IsOptional()
  @IsDateString()
  dateEcheance?: string
}
