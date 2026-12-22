import { ApiPropertyOptional } from '@nestjs/swagger'
import { Transform } from 'class-transformer'
import {
  ArrayNotEmpty,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString
} from 'class-validator'
import { Offre } from '../../../domain/offre/offre'
import {
  transformStringToArray,
  transformStringToBoolean,
  transformStringToFloat,
  transformStringToInteger
} from './utils/transformers'

// Codes « domain » de l'API Engagement, tous types de mission confondus
const DOMAINES_API_ENGAGEMENT =
  'animaux, autre, batiment-industrie-logistique, benevolat-competences, communication, culture-loisirs, education, emploi, environnement, gestion-finance-droit, humanitaire, memoire-et-citoyennete, numerique, prevention-protection, recherche, sante, service-public-defense-securite, sport, solidarite-insertion, vivre-ensemble'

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

export class GetOffresEngagementQueryParams {
  @ApiPropertyOptional({
    enum: Offre.Engagement.TypeMission,
    isArray: true,
    default: [Offre.Engagement.TypeMission.SERVICE_CIVIQUE],
    description:
      'Répétable : le volontariat cherche sapeurs-pompiers et réserve opérationnelle ensemble'
  })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(Offre.Engagement.TypeMission, { each: true })
  @Transform(params => transformStringToArray(params, 'typeMission'))
  typeMission?: Offre.Engagement.TypeMission[]

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Transform(params => transformStringToInteger(params, 'page'))
  page?: number

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Transform(params => transformStringToInteger(params, 'limit'))
  limit?: number

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Transform(params => transformStringToFloat(params, 'lat'))
  lat?: number

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Transform(params => transformStringToFloat(params, 'lon'))
  lon?: number

  @ApiPropertyOptional()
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
    isArray: true,
    type: String,
    description: `Répétable. ${DOMAINES_API_ENGAGEMENT}`
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @Transform(params => transformStringToArray(params, 'domaine'))
  domaine?: string[]

  @ApiPropertyOptional({ example: 'Mentorat parrainage' })
  @IsOptional()
  @IsString()
  activite?: string

  @ApiPropertyOptional({
    description:
      'true : missions faisables de chez soi ; false : missions sur place'
  })
  @IsOptional()
  @IsBoolean()
  @Transform(params => transformStringToBoolean(params, 'aDistance'))
  aDistance?: boolean

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  @Transform(params => transformStringToBoolean(params, 'ouvertAuxMineurs'))
  ouvertAuxMineurs?: boolean

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  @Transform(params => transformStringToBoolean(params, 'accessiblePMR'))
  accessiblePMR?: boolean
}

export class ServicesCiviqueCriteresBody implements GetServicesCiviqueQuery {
  @ApiPropertyOptional({
    enum: Offre.Engagement.TypeMission,
    isArray: true,
    description:
      'Absent : service civique. Un type ou une liste (alerte de volontariat)'
  })
  @IsOptional()
  @IsEnum(Offre.Engagement.TypeMission, { each: true })
  typeMission?: Offre.Engagement.TypeMission | Offre.Engagement.TypeMission[]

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
