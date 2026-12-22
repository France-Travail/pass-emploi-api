import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import { Offre } from '../../../domain/offre/offre'

class Pagination {
  @ApiProperty()
  total: number
}

class LocalisationServiceCiviqueQueryModel {
  @ApiProperty()
  latitude: number

  @ApiProperty()
  longitude: number
}

export class ServiceCiviqueQueryModel {
  @ApiProperty()
  id: string

  @ApiProperty({
    enum: Offre.ServiceCivique.Domaine
  })
  domaine: string

  @ApiProperty()
  titre: string

  @ApiPropertyOptional()
  ville?: string

  @ApiPropertyOptional()
  organisation?: string

  @ApiPropertyOptional({
    example: '2022-02-15T10:12:14.000Z'
  })
  dateDeDebut?: string

  @ApiPropertyOptional()
  localisation?: LocalisationServiceCiviqueQueryModel
}

export class FavoriOffreServiceCiviqueQueryModel {
  @ApiProperty()
  id: string

  @ApiPropertyOptional({ enum: Offre.Engagement.TypeMission })
  typeMission?: Offre.Engagement.TypeMission

  @ApiProperty({
    format: 'date-time'
  })
  dateCreation: string

  @ApiProperty({
    format: 'date-time',
    required: false
  })
  dateCandidature?: string
}

export class ServicesCiviqueQueryModel {
  @ApiProperty({ type: Pagination })
  pagination: Pagination

  @ApiProperty({ type: ServiceCiviqueQueryModel, isArray: true })
  results: ServiceCiviqueQueryModel[]
}

export class OffreEngagementQueryModel extends ServiceCiviqueQueryModel {
  @ApiProperty({ enum: Offre.Engagement.TypeMission })
  typeMission: Offre.Engagement.TypeMission

  @ApiProperty({
    description: 'Mission faisable de chez soi, en tout ou partie'
  })
  aDistance: boolean

  @ApiPropertyOptional({ example: '2 jours par mois' })
  rythme?: string

  @ApiPropertyOptional({ example: 'Mentorat parrainage' })
  activite?: string
}

export class OffresEngagementQueryModel {
  @ApiProperty({ type: Pagination })
  pagination: Pagination

  @ApiProperty({ type: OffreEngagementQueryModel, isArray: true })
  results: OffreEngagementQueryModel[]
}

export class DetailServiceCiviqueQueryModel {
  @ApiProperty({
    enum: Offre.ServiceCivique.Domaine
  })
  domaine: string

  @ApiProperty()
  titre: string

  @ApiPropertyOptional()
  ville?: string

  @ApiPropertyOptional()
  organisation?: string

  @ApiPropertyOptional({
    example: '2022-02-15T10:12:14.000Z'
  })
  dateDeDebut?: string

  @ApiPropertyOptional({
    example: '2022-02-15T10:12:14.000Z'
  })
  dateDeFin?: string

  @ApiPropertyOptional()
  description?: string

  @ApiPropertyOptional()
  lienAnnonce?: string

  @ApiPropertyOptional()
  adresseOrganisation?: string

  @ApiPropertyOptional()
  adresseMission?: string

  @ApiPropertyOptional()
  urlOrganisation?: string

  @ApiPropertyOptional()
  codeDepartement?: string

  @ApiPropertyOptional()
  codePostal?: string

  @ApiPropertyOptional()
  descriptionOrganisation?: string
}

class IndemnisationOffreEngagementQueryModel {
  @ApiProperty({ example: 60 })
  montant: number

  @ApiPropertyOptional({ example: 130 })
  montantMax?: number

  @ApiPropertyOptional({ enum: ['hour', 'day', 'month', 'year'] })
  unite?: string

  @ApiPropertyOptional({ enum: ['gross', 'net'] })
  type?: string
}

export class DetailOffreEngagementQueryModel extends DetailServiceCiviqueQueryModel {
  @ApiProperty()
  id: string

  @ApiPropertyOptional({ enum: Offre.Engagement.TypeMission })
  typeMission?: Offre.Engagement.TypeMission

  @ApiProperty({
    description: 'Mission faisable de chez soi, en tout ou partie'
  })
  aDistance: boolean

  @ApiPropertyOptional({ example: '2 jours par mois' })
  rythme?: string

  @ApiPropertyOptional({ example: 'Mentorat parrainage' })
  activite?: string

  @ApiPropertyOptional({ example: 10 })
  nombrePlaces?: number

  @ApiProperty({ type: [String], example: ['Avoir plus de 18 ans'] })
  prerequis: string[]

  @ApiProperty({
    type: [String],
    description: "Public aidé, codes de l'API Engagement",
    example: ['children']
  })
  publicsAides: string[]

  @ApiPropertyOptional()
  ouvertAuxMineurs?: boolean

  @ApiPropertyOptional()
  accessiblePMR?: boolean

  @ApiPropertyOptional({ type: IndemnisationOffreEngagementQueryModel })
  indemnisation?: IndemnisationOffreEngagementQueryModel
}
