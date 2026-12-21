import { Authentification } from '../../../domain/authentification'
import { Profil } from '../../../domain/profil'
import { ConseillerSqlModel } from '../../sequelize/models/conseiller.sql-model'
import { JeuneInviteSqlModel } from '../../sequelize/models/jeune-invite.sql-model'
import { JeuneSqlModel } from '../../sequelize/models/jeune.sql-model'

export function fromConseillerSqlToUtilisateur(
  conseillerSqlModel: ConseillerSqlModel,
  roles: Authentification.Role[] = []
): Authentification.Utilisateur {
  return {
    id: conseillerSqlModel.id,
    idAuthentification: conseillerSqlModel.idAuthentification,
    prenom: conseillerSqlModel.prenom,
    nom: conseillerSqlModel.nom,
    email: conseillerSqlModel.email ? conseillerSqlModel.email : undefined,
    username: conseillerSqlModel.username || undefined,
    profil: {
      structure: conseillerSqlModel.structure,
      dispositif: conseillerSqlModel.dispositif
    },
    type: Authentification.Type.CONSEILLER,
    dateDerniereConnexion:
      conseillerSqlModel.dateDerniereConnexion ?? undefined,
    datePremiereConnexion: conseillerSqlModel.dateCreation || undefined,
    roles
  }
}

export function fromJeuneInviteSqlToUtilisateur(
  jeuneInviteSqlModel: JeuneInviteSqlModel
): Authentification.Utilisateur {
  return {
    id: jeuneInviteSqlModel.id,
    idAuthentification: jeuneInviteSqlModel.idAuthentification,
    prenom: jeuneInviteSqlModel.prenom,
    nom: '',
    profil: { structure: Profil.Structure.INVITE, dispositif: null },
    type: Authentification.Type.JEUNE,
    appVersion: jeuneInviteSqlModel.appVersion ?? undefined,
    installationId: jeuneInviteSqlModel.installationId ?? undefined,
    roles: []
  }
}

export function fromJeuneSqlToUtilisateur(
  jeuneSqlModel: JeuneSqlModel
): Authentification.Utilisateur {
  return {
    id: jeuneSqlModel.id,
    idAuthentification: jeuneSqlModel.idAuthentification,
    ...(jeuneSqlModel.idAuthentificationPrecedent && {
      idAuthentificationPrecedent: jeuneSqlModel.idAuthentificationPrecedent
    }),
    prenom: jeuneSqlModel.prenom,
    nom: jeuneSqlModel.nom,
    email: jeuneSqlModel.email ? jeuneSqlModel.email : undefined,
    profil: {
      structure: jeuneSqlModel.structure,
      dispositif: jeuneSqlModel.dispositif
    },
    type: Authentification.Type.JEUNE,
    dateDerniereConnexion: jeuneSqlModel.dateDerniereConnexion || undefined,
    datePremiereConnexion: jeuneSqlModel.datePremiereConnexion || undefined,
    roles: []
  }
}
