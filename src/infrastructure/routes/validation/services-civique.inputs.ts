import { ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString
} from 'class-validator'
import { Offre } from '../../../domain/offre/offre'
import {
  transformStringToFloat,
  transformStringToInteger
} from './utils/transformers'

export interface GetServicesCiviqueQuery {
  lat?: number
  lon?: number
  distance?: number
  dateDeDebutMinimum?: string
  dateDeDebutMaximum?: string
  domaine?: string
}

export class GetServicesCiviqueQueryParams implements GetServicesCiviqueQuery {
  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  @Transform(params => transformStringToInteger(params, 'page'))
  page?: number

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  @IsNumber()
  @Transform(params => transformStringToInteger(params, 'limit'))
  limit?: number

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  @IsNumber()
  @Transform(params => transformStringToFloat(params, 'lat'))
  lat: number

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  @IsNumber()
  @Transform(params => transformStringToFloat(params, 'lon'))
  lon: number

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  @IsNumber()
  @Transform(params => transformStringToInteger(params, 'distance'))
  distance?: number

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateDeDebutMinimum?: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateDeDebutMaximum?: string

  @ApiPropertyOptional({
    description: Object.values(Offre.ServiceCivique.Domaine).join(', ')
  })
  @IsString()
  @IsOptional()
  domaine?: string
}

export class GetOffresEngagementQueryParams extends GetServicesCiviqueQueryParams {
  @ApiPropertyOptional({
    enum: Offre.Engagement.TypeMission,
    default: Offre.Engagement.TypeMission.SERVICE_CIVIQUE
  })
  @IsOptional()
  @IsEnum(Offre.Engagement.TypeMission)
  typeMission?: Offre.Engagement.TypeMission
}

export class ServicesCiviqueCriteresBody implements GetServicesCiviqueQuery {
  @ApiPropertyOptional({
    enum: Offre.Engagement.TypeMission,
    description: 'Absent : service civique'
  })
  @IsOptional()
  @IsEnum(Offre.Engagement.TypeMission)
  typeMission?: Offre.Engagement.TypeMission

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  lat: number

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  lon: number

  @ApiPropertyOptional()
  @IsNumber()
  @IsOptional()
  @IsNumber()
  distance?: number

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  dateDeDebutMinimum?: string

  @ApiPropertyOptional({
    description: Object.values(Offre.ServiceCivique.Domaine).join(', ')
  })
  @IsString()
  @IsOptional()
  domaine?: string
}
