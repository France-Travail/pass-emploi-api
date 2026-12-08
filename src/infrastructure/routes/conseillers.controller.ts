import { Controller, ForbiddenException, Get, Param } from '@nestjs/common'
import { Utilisateur } from '../../domain/utilisateur'
import { UtilisateurConnecte } from '../auth/oidc.auth-guard'
import { JeuneSqlModel } from '../sequelize/models/jeune.sql-model'

interface JeuneDuPortefeuille {
  id: string
  prenom: string
  nom: string
}

@Controller('conseillers')
export class ConseillersController {
  @Get(':idConseiller/jeunes')
  async getJeunes(
    @Param('idConseiller') idConseiller: string,
    @UtilisateurConnecte() utilisateur: Utilisateur
  ): Promise<JeuneDuPortefeuille[]> {
    if (
      utilisateur.type !== Utilisateur.Type.CONSEILLER ||
      utilisateur.id !== idConseiller
    ) {
      throw new ForbiddenException()
    }

    const jeunes = await JeuneSqlModel.findAll({
      where: { idConseiller },
      order: [
        ['nom', 'ASC'],
        ['prenom', 'ASC']
      ]
    })
    return jeunes.map(jeune => ({
      id: jeune.id,
      prenom: jeune.prenom,
      nom: jeune.nom
    }))
  }
}
