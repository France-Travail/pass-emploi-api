import { Controller, Get, Param } from '@nestjs/common'
import {
  GetJeunesDuConseillerQueryHandler,
  JeuneQueryModel
} from '../../application/queries/get-jeunes-du-conseiller.query.handler'
import { Utilisateur } from '../../domain/utilisateur'
import { UtilisateurConnecte } from '../auth/oidc.auth-guard'
import { handleResult } from './result.handler'

@Controller('conseillers')
export class ConseillersController {
  constructor(
    private readonly getJeunesDuConseillerQueryHandler: GetJeunesDuConseillerQueryHandler
  ) {}

  @Get(':idConseiller/jeunes')
  async getJeunes(
    @Param('idConseiller') idConseiller: string,
    @UtilisateurConnecte() utilisateur: Utilisateur
  ): Promise<JeuneQueryModel[]> {
    return handleResult(
      await this.getJeunesDuConseillerQueryHandler.execute(
        { idConseiller },
        utilisateur
      )
    )
  }
}
