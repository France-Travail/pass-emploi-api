import { ApiProperty } from '@nestjs/swagger'
import { Type } from 'class-transformer'
import {
  Equals,
  IsEmail,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  ValidateIf,
  ValidateNested
} from 'class-validator'
import { Authentification } from '../../../domain/authentification'
import { VerificationStatutFT } from '../../../domain/jeune/verification-statut-ft'
import { Profil } from '../../../domain/profil'

export class ProfilPayload {
  @ApiProperty({ enum: Profil.Structure })
  @IsEnum(Profil.Structure)
  structure: Profil.Structure

  @ApiProperty({ enum: Profil.Dispositif, nullable: true })
  @IsOptional()
  @IsEnum(Profil.Dispositif)
  dispositif: Profil.Dispositif | null
}

export class PutUtilisateurPayload {
  @ApiProperty()
  @IsString()
  @IsOptional()
  nom?: string

  @ApiProperty()
  @IsString()
  @IsOptional()
  prenom?: string

  @ApiProperty()
  @IsString()
  @IsOptional()
  @IsEmail()
  email?: string

  @ApiProperty()
  @IsString()
  @IsOptional()
  username?: string

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  installationId?: string

  @ApiProperty({ required: false, enum: Authentification.Application })
  @IsString()
  @IsOptional()
  application?: string

  @ApiProperty()
  @IsString()
  @IsIn([Authentification.Type.JEUNE, Authentification.Type.CONSEILLER])
  type: Authentification.Type

  @ApiProperty({ type: ProfilPayload })
  @ValidateNested()
  @Type(() => ProfilPayload)
  profil: ProfilPayload
}

export class GetUtilisateurQueryParams {
  @ApiProperty()
  @IsString()
  @IsIn([Authentification.Type.JEUNE, Authentification.Type.CONSEILLER])
  typeUtilisateur: Authentification.Type

  @ApiProperty({ enum: Profil.Structure })
  @IsEnum(Profil.Structure)
  structure: Profil.Structure

  @ApiProperty({ enum: Profil.Dispositif, required: false })
  @IsOptional()
  @IsEnum(Profil.Dispositif)
  dispositif?: Profil.Dispositif
}

// Soit le dispositif lu chez France Travail, soit { echec: true }
export class PutVerificationStatutFTPayload {
  @ApiProperty({
    enum: VerificationStatutFT.DISPOSITIFS_VERIFIES,
    required: false,
    description: 'Requis sauf si echec vaut true'
  })
  @ValidateIf(payload => payload.echec !== true)
  @IsIn(VerificationStatutFT.DISPOSITIFS_VERIFIES)
  dispositif?: VerificationStatutFT.DispositifVerifie

  @ApiProperty({
    required: false,
    description:
      "true si la vérification n'a pas abouti (jeton FT introuvable ou refusé, erreur FT)"
  })
  @IsOptional()
  @Equals(true)
  echec?: true
}
