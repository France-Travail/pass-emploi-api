import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf
} from 'class-validator'
import { Type } from 'class-transformer'
import { DISPOSITIFS_FT_ACCOMPAGNES, Profil } from '../../../domain/profil'
import { Communication } from '../../../domain/communication'
import { Deploiement } from '../../../domain/deploiement'
import { Notification } from '../../../domain/notification/notification'
import { Planificateur } from '../../../domain/planificateur'

export class TeleverserCsvPayload {
  @ApiProperty({ type: 'string', format: 'binary' })
  @ValidateIf(() => false)
  fichier: Express.Multer.File
}

export class DesarchiverJeunePayload {
  @ApiPropertyOptional({
    description:
      'Conseiller à qui rattacher le jeune. Incompatible avec idJeuneRecree.'
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  idConseiller?: string

  @ApiPropertyOptional({
    description:
      "Compte que le jeune s'est recréé : les données de l'archive y sont versées. Incompatible avec idConseiller."
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  idJeuneRecree?: string
}

export class DesarchiverJeunesConseillerPayload {
  @ApiProperty({
    description: 'Email du conseiller à qui rattacher les jeunes'
  })
  @IsString()
  @IsNotEmpty()
  emailConseiller: string

  @ApiProperty({
    description: 'Population de migration qui a archivé les jeunes à tort'
  })
  @IsString()
  @IsNotEmpty()
  idPopulation: string
}

export class ChangerAgenceConseillerPayload {
  @ApiProperty()
  @IsString()
  idConseiller: string

  @ApiProperty()
  @IsString()
  idNouvelleAgence: string
}

export class ModifierAgenceFTConseillerPayload {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  idConseiller: string

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  idAgence: string
}

export class ModifierDispositifFTConseillerPayload {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  idConseiller: string

  @ApiProperty({
    enum: DISPOSITIFS_FT_ACCOMPAGNES.dispositifs!,
    example: 'CEJ'
  })
  @IsIn(DISPOSITIFS_FT_ACCOMPAGNES.dispositifs!)
  dispositif: Profil.Dispositif
}

export class LogoutJeunesPayload {
  @ApiProperty({ enum: Profil.Dispositif })
  @IsEnum(Profil.Dispositif)
  dispositif: Profil.Dispositif
}

export class FusionnerAgencesPayload {
  @ApiProperty()
  @IsString()
  idAgenceSource: string

  @ApiProperty()
  @IsString()
  idAgenceCible: string
}

export class TransfererJeunesPayload {
  @ApiProperty()
  @IsString()
  idConseillerSource: string

  @ApiProperty()
  @IsString()
  idConseillerCible: string

  @ApiProperty()
  @IsArray()
  @ArrayNotEmpty()
  idsJeunes: string[]
}

export class CreerJeuneSupportPayload {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  idConseiller: string

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  firstName: string

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  lastName: string

  @ApiProperty()
  @IsEmail()
  @IsNotEmpty()
  email: string

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  motif?: string
}

export class SuperviseursPayload {
  @ApiProperty({ type: String, isArray: true })
  @IsArray()
  @ArrayNotEmpty()
  @IsEmail({}, { each: true })
  emails: string[]
}

export class CreerFonctionnalitePayload {
  @ApiProperty({
    description:
      'Identifiant de la fonctionnalité, choisi à la création. Rejouer la route avec le même id ne change rien.',
    example: 'PLAN_ACTION'
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  id: string
}

export class CreerPopulationPayload {
  @ApiProperty({
    description: 'Identifiant de la population, choisi à la création',
    example: 'PILOTE_1J1S'
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  id: string

  @ApiPropertyOptional({ example: 'Beta testeurs 1J1S' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  description?: string
}

export class ConseillersPopulationPayload {
  @ApiProperty({
    description: "Identifiant d'une population existante",
    example: 'PILOTE_1J1S'
  })
  @IsString()
  @IsNotEmpty()
  idPopulation: string

  @ApiProperty({
    type: String,
    isArray: true,
    example: ['a.dupont@francetravail.fr', 'b.martin@milo.fr']
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsEmail({}, { each: true })
  emailConseillers: string[]
}

export class SupprimerConseillersPopulationPayload {
  @ApiProperty({
    description: "Identifiant d'une population existante",
    example: 'PILOTE_1J1S'
  })
  @IsString()
  @IsNotEmpty()
  idPopulation: string

  @ApiPropertyOptional({
    type: String,
    isArray: true,
    description: 'Requis et non vide, sauf si supprimerTous vaut true'
  })
  @ValidateIf(payload => !payload.supprimerTous)
  @IsArray()
  @ArrayNotEmpty()
  @IsEmail({}, { each: true })
  emailConseillers?: string[]

  @ApiPropertyOptional({
    description: 'Retire tous les conseillers de la population'
  })
  @IsOptional()
  @IsBoolean()
  @IsIn([false, true])
  supprimerTous?: boolean
}

export class ProfilPopulationPayload {
  @ApiProperty({
    description: "Identifiant d'une population existante",
    example: 'PILOTE_1J1S'
  })
  @IsString()
  @IsNotEmpty()
  idPopulation: string

  @ApiProperty({ enum: Profil.Structure, example: 'FRANCE_TRAVAIL' })
  @IsEnum(Profil.Structure)
  structure: Profil.Structure

  @ApiPropertyOptional({
    enum: Profil.Dispositif,
    description: 'Absent = tous les dispositifs de la structure',
    example: 'CEJ'
  })
  @IsOptional()
  @IsEnum(Profil.Dispositif)
  dispositif?: Profil.Dispositif
}

export class StructuresMiloPopulationPayload {
  @ApiProperty({
    description: "Identifiant d'une population existante",
    example: 'PILOTE_1J1S'
  })
  @IsString()
  @IsNotEmpty()
  idPopulation: string

  @ApiProperty({
    type: String,
    isArray: true,
    description:
      'Ids des structures MiLo, voir la table structure_milo, 100 au plus',
    example: ['80620S00', '75056S00']
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  idStructuresMilo: string[]
}

export class AgencesFTPopulationPayload {
  @ApiProperty({
    description: "Identifiant d'une population existante",
    example: 'PILOTE_1J1S'
  })
  @IsString()
  @IsNotEmpty()
  idPopulation: string

  @ApiProperty({
    type: String,
    isArray: true,
    description:
      'Ids des agences France Travail, voir la table agence, 100 au plus',
    example: ['75056', '13055']
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  idAgences: string[]
}

export class AjouterAgencesFTPopulationPayload extends AgencesFTPopulationPayload {
  @ApiPropertyOptional({
    enum: Profil.Dispositif,
    isArray: true,
    description:
      'Restreint la cible aux conseillers qui portent l’un de ces dispositifs, et à leurs jeunes. S’applique à toutes les agences de la liste. Absent = toute l’agence.',
    example: ['CEJ', 'AIJ']
  })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsEnum(Profil.Dispositif, { each: true })
  dispositifs?: Profil.Dispositif[]
}

export class CreerDeploiementPayload {
  @ApiProperty({
    enum: Deploiement.Nature,
    description:
      'FONCTIONNALITE active un drapeau pour les jeunes, MIGRATION bloque la connexion des jeunes et conseillers',
    example: 'FONCTIONNALITE'
  })
  @IsEnum(Deploiement.Nature)
  nature: Deploiement.Nature

  @ApiProperty({
    description:
      "Identifiant d'une population existante, voir GET /support/populations",
    example: 'PILOTE_1J1S'
  })
  @IsString()
  @IsNotEmpty()
  idPopulation: string

  @ApiPropertyOptional({
    description:
      'Requis pour la nature FONCTIONNALITE, interdit pour MIGRATION, voir GET /support/fonctionnalites',
    example: 'PLAN_ACTION'
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  idFonctionnalite?: string

  @ApiProperty({
    description:
      'Date ISO 8601 à partir de laquelle le déploiement est actif, comparée en UTC',
    example: '2026-10-13T00:00:00.000Z'
  })
  @IsISO8601()
  dateActivation: string
}

export class ModifierDateDeploiementPayload {
  @ApiProperty({
    description:
      'Nouvelle date ISO 8601 à partir de laquelle le déploiement est actif, comparée en UTC',
    example: '2026-11-02T00:00:00.000Z'
  })
  @IsISO8601()
  dateActivation: string
}

export class CreerCommunicationPayload {
  @ApiProperty({
    description:
      "Identifiant d'une population existante, voir GET /support/populations",
    example: 'PHASE_C'
  })
  @IsString()
  @IsNotEmpty()
  idPopulation: string

  @ApiProperty({ enum: Communication.Destinataire, example: 'CONSEILLER' })
  @IsEnum(Communication.Destinataire)
  destinataire: Communication.Destinataire

  @ApiProperty({
    enum: Communication.Type,
    description:
      'IN_APP : message affiché dans l’application entre les deux dates. NOTIFICATION : envoyée aux jeunes ciblés (destinataire JEUNE uniquement, push requis), une seule fois, au premier passage du cron quotidien après dateDebut.',
    example: 'IN_APP'
  })
  @IsEnum(Communication.Type)
  type: Communication.Type

  @ApiProperty({
    description: 'Date ISO 8601 de début de visibilité (incluse), en UTC',
    example: '2026-09-30T00:00:00.000Z'
  })
  @IsISO8601()
  dateDebut: string

  @ApiPropertyOptional({
    description:
      'Date ISO 8601 de fin de visibilité (exclue), en UTC. Absente = visible indéfiniment pour IN_APP (jusqu’à suppression) ; interdite pour NOTIFICATION, qui ne peut pas être rappelée une fois envoyée.',
    example: '2026-10-15T00:00:00.000Z'
  })
  @IsOptional()
  @IsISO8601()
  dateFin?: string

  @ApiProperty({ example: 'Votre application évolue' })
  @IsString()
  @IsNotEmpty()
  titre: string

  @ApiProperty({
    description: 'Texte brut, les sauts de ligne (\\n) sont respectés',
    example:
      'Le 15 octobre 2026, l’application pass emploi ne sera plus disponible. Vos services seront accessibles sur l’application Parcours Emploi.'
  })
  @IsString()
  @IsNotEmpty()
  contenu: string

  @ApiPropertyOptional({
    description:
      "Libellé du bouton d'une communication IN_APP. JEUNE : avec ctaUrlAndroid et ctaUrlIos. CONSEILLER : avec ctaUrl. À renseigner ensemble ou à omettre ensemble.",
    example: 'Télécharger Parcours Emploi'
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  ctaLabel?: string

  @ApiPropertyOptional({
    description:
      'CONSEILLER seulement : lien du bouton, ouvert dans un nouvel onglet du portail. Adresse complète commençant par https://. Requis si ctaLabel est renseigné.',
    example: 'https://tally.so/r/exemple'
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  ctaUrl?: string

  @ApiPropertyOptional({
    description:
      'JEUNE seulement. Requis si ctaLabel ou ctaUrlIos est renseigné'
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  ctaUrlAndroid?: string

  @ApiPropertyOptional({
    description:
      'JEUNE seulement. Requis si ctaLabel ou ctaUrlAndroid est renseigné'
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  ctaUrlIos?: string

  @ApiPropertyOptional({
    enum: Notification.TypeNotifManuelle,
    description:
      'Interdit pour IN_APP. Pilote la page ouverte au clic sur la notification pour NOTIFICATION ; absent, l’app ne redirige nulle part.',
    example: 'MIGRATION_PARCOURS_EMPLOI'
  })
  @IsOptional()
  @IsEnum(Notification.TypeNotifManuelle)
  typeNotification?: Notification.Type

  @ApiPropertyOptional({
    description:
      'Requis pour NOTIFICATION (envoyée en push si true, visible seulement dans le centre de notifications si false), interdit pour IN_APP.',
    example: true
  })
  @IsOptional()
  @IsBoolean()
  push?: boolean
}

export class ListerJobsQueryParams {
  @ApiProperty({
    enum: ['waiting', 'active', 'delayed', 'completed', 'failed', 'paused'],
    description: 'Statut des jobs à lister'
  })
  @IsEnum(['waiting', 'active', 'delayed', 'completed', 'failed', 'paused'])
  statut: Planificateur.StatutJob

  @ApiPropertyOptional({
    enum: Planificateur.JobType,
    description: 'Filtrer par type de job'
  })
  @IsOptional()
  @IsEnum(Planificateur.JobType)
  jobType?: Planificateur.JobType

  @ApiPropertyOptional({
    type: Number,
    description: 'Index de début pour la pagination (défaut : 0)'
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  debut?: number

  @ApiPropertyOptional({
    type: Number,
    description: 'Index de fin pour la pagination (défaut : 20)'
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  fin?: number
}
