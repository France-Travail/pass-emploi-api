import { isAxiosError } from 'axios'
import {
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException
} from '@nestjs/common'
import { Op, QueryTypes } from 'sequelize'
import {
  ConseillerInactifError,
  NonTrouveError
} from 'src/building-blocks/types/domain-error'
import { failure, Result, success } from 'src/building-blocks/types/result'
import { OidcClient } from 'src/infrastructure/clients/oidc-client.db'
import {
  estInvite,
  estMilo,
  Profil,
  StructureEtDispositifs
} from '../../domain/profil'
import { filtreStructureEtDispositifs } from '../sequelize/filtre-structures-dispositifs'
import { Authentification } from '../../domain/authentification'
import { ConseillerSqlModel } from '../sequelize/models/conseiller.sql-model'
import { JeuneInviteSqlModel } from '../sequelize/models/jeune-invite.sql-model'
import { JeuneSqlModel } from '../sequelize/models/jeune.sql-model'
import { SuperviseurSqlModel } from '../sequelize/models/superviseur.sql-model'
import {
  fromConseillerSqlToUtilisateur,
  fromJeuneInviteSqlToUtilisateur,
  fromJeuneSqlToUtilisateur
} from './mappers/authentification.mappers'
import { rootLogger, toEcsError } from '../../utils/logger.module'

@Injectable()
export class AuthentificationSqlOidcRepository
  implements Authentification.Repository
{
  private logger: Logger

  constructor(private oidcClient: OidcClient) {
    this.logger = new Logger('AuthentificationSqlOidcRepository')
  }

  async getConseiller(
    idUtilisateurAuth: string
  ): Promise<Authentification.Utilisateur | undefined> {
    const conseillerSqlModel = await ConseillerSqlModel.findOne({
      where: {
        idAuthentification: idUtilisateurAuth
      }
    })

    if (conseillerSqlModel) {
      const roles = []
      const estSuperviseur = await this.estConseillerSuperviseur(
        {
          structure: conseillerSqlModel.structure,
          dispositif: conseillerSqlModel.dispositif
        },
        conseillerSqlModel.email
      )
      if (estSuperviseur) roles.push(Authentification.Role.SUPERVISEUR)

      return fromConseillerSqlToUtilisateur(conseillerSqlModel, roles)
    }

    return undefined
  }

  async getJeuneByStructureEtDispositifs(
    idUtilisateurAuth: string,
    structureEtDispositifs: StructureEtDispositifs
  ): Promise<Authentification.Utilisateur | undefined> {
    if (estInvite(structureEtDispositifs.structure)) {
      return this.getJeuneInvite(idUtilisateurAuth)
    }

    const jeuneSqlModel = await JeuneSqlModel.findOne({
      where: {
        idAuthentification: idUtilisateurAuth,
        ...filtreStructureEtDispositifs(structureEtDispositifs)
      }
    })

    if (jeuneSqlModel) {
      return fromJeuneSqlToUtilisateur(jeuneSqlModel)
    }

    return undefined
  }

  async getJeuneInvite(
    idUtilisateurAuth: string
  ): Promise<Authentification.Utilisateur | undefined> {
    const jeuneInviteSqlModel = await JeuneInviteSqlModel.findOne({
      where: {
        idAuthentification: idUtilisateurAuth
      }
    })

    if (jeuneInviteSqlModel) {
      return fromJeuneInviteSqlToUtilisateur(jeuneInviteSqlModel)
    }

    return undefined
  }

  async creerJeuneInvite(jeuneInvite: {
    id: string
    idAuthentification: string
    prenom: string
    dateCreation: Date
  }): Promise<void> {
    await JeuneInviteSqlModel.creer({
      id: jeuneInvite.id,
      idAuthentification: jeuneInvite.idAuthentification,
      prenom: jeuneInvite.prenom,
      dateCreation: jeuneInvite.dateCreation,
      pushNotificationToken: null,
      dateDerniereActivite: jeuneInvite.dateCreation,
      appVersion: null,
      installationId: null,
      instanceId: null,
      timezone: null,
      dateSignatureCGU: null,
      dateReprise: null
    })
  }

  async getJeuneByIdAuthentification(
    idUtilisateurAuth: string
  ): Promise<Authentification.Utilisateur | undefined> {
    const jeuneSqlModel = await JeuneSqlModel.findOne({
      where: {
        idAuthentification: idUtilisateurAuth
      }
    })

    if (jeuneSqlModel) {
      return fromJeuneSqlToUtilisateur(jeuneSqlModel)
    }

    return undefined
  }

  async getJeuneById(
    id: string
  ): Promise<Authentification.Utilisateur | undefined> {
    const jeuneSqlModel = await JeuneSqlModel.findByPk(id)

    if (jeuneSqlModel) {
      return fromJeuneSqlToUtilisateur(jeuneSqlModel)
    }

    return undefined
  }

  async getJeuneMiloByIdAuthentificationPrecedent(
    idAuthentificationPrecedent: string
  ): Promise<Authentification.Utilisateur | undefined> {
    const jeuneSqlModel = await JeuneSqlModel.findOne({
      where: {
        idAuthentificationPrecedent,
        structure: Profil.Structure.MILO
      }
    })

    if (jeuneSqlModel) {
      return fromJeuneSqlToUtilisateur(jeuneSqlModel)
    }

    return undefined
  }

  async remplacerIdAuthentificationJeune(
    idJeune: string,
    nouvelIdAuthentification: string
  ): Promise<boolean> {
    const [, nombreDeLignesModifiees] = await JeuneSqlModel.sequelize!.query(
      `UPDATE jeune
       SET id_authentification_precedent = id_authentification,
           id_authentification = :nouvelIdAuthentification
       WHERE id = :idJeune
         AND id_authentification_precedent IS NULL`,
      {
        type: QueryTypes.UPDATE,
        replacements: {
          idJeune,
          nouvelIdAuthentification
        }
      }
    )
    return nombreDeLignesModifiees === 1
  }

  async getJeuneByEmail(
    email: string,
    structure?: Profil.Structure
  ): Promise<Authentification.Utilisateur | undefined> {
    const jeuneSqlModel = await JeuneSqlModel.findOne({
      where: {
        email,
        ...(structure ? { structure } : {})
      }
    })

    if (jeuneSqlModel) {
      return fromJeuneSqlToUtilisateur(jeuneSqlModel)
    }

    return undefined
  }

  async update(utilisateur: Authentification.Utilisateur): Promise<void> {
    if (Authentification.estJeune(utilisateur.type)) {
      await JeuneSqlModel.update(
        {
          idAuthentification: utilisateur.idAuthentification,
          email: utilisateur.email,
          nom: utilisateur.nom,
          prenom: utilisateur.prenom,
          dateDerniereConnexion: utilisateur.dateDerniereConnexion,
          datePremiereConnexion: utilisateur.datePremiereConnexion
        },
        { where: { id: utilisateur.id } }
      )
    } else if (Authentification.estConseiller(utilisateur.type)) {
      await ConseillerSqlModel.update(
        {
          idAuthentification: utilisateur.idAuthentification,
          email: utilisateur.email,
          username: utilisateur.username,
          nom: utilisateur.nom,
          prenom: utilisateur.prenom,
          dateDerniereConnexion: utilisateur.dateDerniereConnexion,
          datePremiereConnexion: utilisateur.datePremiereConnexion
        },
        { where: { id: utilisateur.id } }
      )
    }
  }

  async save(
    utilisateur: Authentification.Utilisateur,
    dateCreation?: Date
  ): Promise<void> {
    if (Authentification.estConseiller(utilisateur.type)) {
      await ConseillerSqlModel.upsert({
        id: utilisateur.id,
        nom: utilisateur.nom,
        prenom: utilisateur.prenom,
        email: utilisateur.email ?? null,
        username: utilisateur.username ?? null,
        structure: utilisateur.profil.structure,
        dispositif: utilisateur.profil.dispositif,
        idAuthentification: utilisateur.idAuthentification,
        dateCreation: dateCreation ?? undefined,
        dateDerniereConnexion: utilisateur.dateDerniereConnexion
      })
    }
  }

  async updateJeune(
    utilisateur: Partial<Authentification.Utilisateur>
  ): Promise<void> {
    await JeuneSqlModel.update(
      {
        idAuthentification: utilisateur.idAuthentification
      },
      { where: { id: utilisateur.id } }
    )
  }

  async updateInstallationIdJeune(
    idJeune: string,
    installationId: string
  ): Promise<void> {
    await JeuneSqlModel.update({ installationId }, { where: { id: idJeune } })
  }

  async deleteUtilisateurIdp(idUserCEJ: string): Promise<void> {
    try {
      await this.oidcClient.deleteAccount(idUserCEJ)
      this.logger.debug(`Utilisateur ${idUserCEJ} supprimé de OIDC SSO`)
    } catch (e) {
      rootLogger[estCompteIdpIntrouvable(e) ? 'info' : 'error'](
        {
          context: 'AuthentificationSqlOidcRepository',
          labels: { utilisateur_id: idUserCEJ },
          error: toEcsError(e)
        },
        'Échec de la suppression du compte OIDC'
      )
    }
  }

  async supprimerCompteIdp(idAuthentification: string): Promise<void> {
    await this.oidcClient.deleteAccountByIdAuth(idAuthentification)
  }

  async revoquerTokensIdp(idsAuthentification: string[]): Promise<void> {
    await this.oidcClient.revoquerTokensIdp(idsAuthentification)
  }

  async estConseillerSuperviseur(
    profil: Profil,
    email?: string | null
  ): Promise<boolean> {
    if (estMilo(profil.structure)) return true
    if (!email) return false

    const superviseursParEmail = await SuperviseurSqlModel.findAll({
      where: { email: { [Op.like]: `${email.split('@')[0]}%` } }
    })

    return superviseursParEmail.length > 0
  }

  async recupererAccesPartenaire(
    bearer: string,
    structure: Profil.Structure
  ): Promise<string> {
    return this.oidcClient.exchangeToken(bearer, structure)
  }

  async seFairePasserPourUnConseiller(
    idConseiller: string,
    bearer: string,
    structure: Profil.Structure
  ): Promise<Result<string>> {
    const conseillerSqlModel = await ConseillerSqlModel.findByPk(idConseiller)
    if (!conseillerSqlModel)
      return failure(new NonTrouveError('Conseiller', idConseiller))

    try {
      const accesConseiller = await this.oidcClient.exchangeToken(
        bearer,
        structure,
        {
          sub: conseillerSqlModel.idAuthentification,
          type: Authentification.Type.CONSEILLER
        }
      )

      return success(accesConseiller)
    } catch (e) {
      if (e instanceof UnauthorizedException) {
        return failure(new ConseillerInactifError())
      }
      throw e
    }
  }
}

function estCompteIdpIntrouvable(error: unknown): boolean {
  return (
    error instanceof NotFoundException ||
    (isAxiosError(error) && error.response?.status === 404)
  )
}
