import { ApiProperty } from '@nestjs/swagger'
import { Authentification } from '../../../domain/authentification'
import { Core } from '../../../domain/core'
import { Profil, profilVersStructureLegacy } from '../../../domain/profil'

export class ProfilQueryModel {
  @ApiProperty({ enum: Profil.Structure })
  structure: Profil.Structure

  @ApiProperty({ enum: Profil.Dispositif, nullable: true })
  dispositif: Profil.Dispositif | null
}

export class UtilisateurQueryModel {
  @ApiProperty()
  id: string

  @ApiProperty()
  prenom: string

  @ApiProperty()
  nom: string

  @ApiProperty()
  roles: Authentification.Role[]

  @ApiProperty({ required: false })
  email?: string

  @ApiProperty({ required: false })
  username?: string

  // Rétro-compat connect/mobile (claim userStructure) : repli legacy du profil
  @ApiProperty({
    enum: Core.Structure
  })
  structure: Core.Structure

  @ApiProperty({ type: ProfilQueryModel })
  profil: ProfilQueryModel

  @ApiProperty({
    enum: Authentification.Type
  })
  type: Authentification.Type
}

// Lu par connect au refresh de token, sans le recopier dans les claims
export class UtilisateurAvecStatutFTQueryModel extends UtilisateurQueryModel {
  @ApiProperty({
    description:
      'Vrai si connect doit revérifier auprès de France Travail le statut du jeune non accompagné, puis appeler PUT /auth/users/:idAuthentification/dispositif'
  })
  doitVerifierStatutFT: boolean
}

export class ChatSecretsQueryModel {
  @ApiProperty()
  token: string

  @ApiProperty()
  cle: string
}

export function queryModelFromUtilisateur(
  utilisateur: Authentification.Utilisateur
): UtilisateurQueryModel {
  return {
    id: utilisateur.id,
    prenom: utilisateur.prenom,
    nom: utilisateur.nom,
    email: utilisateur.email,
    username: utilisateur.username,
    structure: profilVersStructureLegacy(utilisateur.profil),
    profil: {
      structure: utilisateur.profil.structure,
      dispositif: utilisateur.profil.dispositif
    },
    type: utilisateur.type,
    roles: utilisateur.roles
  }
}

export function queryModelAvecStatutFT(
  utilisateur: Authentification.Utilisateur,
  doitVerifierStatutFT: boolean
): UtilisateurAvecStatutFTQueryModel {
  return { ...queryModelFromUtilisateur(utilisateur), doitVerifierStatutFT }
}
