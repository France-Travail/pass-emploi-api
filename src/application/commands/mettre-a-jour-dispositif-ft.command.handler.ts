import { Inject, Injectable } from '@nestjs/common'
import { Command } from '../../building-blocks/types/command'
import { CommandHandler } from '../../building-blocks/types/command-handler'
import { NonTrouveError } from '../../building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  Result,
  success
} from '../../building-blocks/types/result'
import {
  Authentification,
  AuthentificationRepositoryToken
} from '../../domain/authentification'
import {
  DispositifNonAccompagne,
  Jeune,
  JeuneRepositoryToken
} from '../../domain/jeune/jeune'
import { Profil, TOUT_PROFIL } from '../../domain/profil'
import { rootLogger } from '../../utils/logger.module'
import {
  queryModelFromUtilisateur,
  UtilisateurQueryModel
} from '../queries/query-models/authentification.query-model'

const CONTEXT_LOG = 'MettreAJourDispositifFTCommandHandler'

export interface MettreAJourDispositifFTCommand extends Command {
  idAuthentification: string
  dispositif: DispositifNonAccompagne
}

@Injectable()
export class MettreAJourDispositifFTCommandHandler extends CommandHandler<
  MettreAJourDispositifFTCommand,
  UtilisateurQueryModel
> {
  readonly profilsAutorises = TOUT_PROFIL

  constructor(
    @Inject(JeuneRepositoryToken)
    private readonly jeuneRepository: Jeune.Repository,
    @Inject(AuthentificationRepositoryToken)
    private readonly authentificationRepository: Authentification.Repository
  ) {
    super(CONTEXT_LOG)
  }

  async handle(
    command: MettreAJourDispositifFTCommand
  ): Promise<Result<UtilisateurQueryModel>> {
    const dispositifChange =
      await this.jeuneRepository.changerDispositifNonAccompagne(
        command.idAuthentification,
        command.dispositif
      )

    const utilisateur =
      await this.authentificationRepository.getJeuneByStructureEtDispositifs(
        command.idAuthentification,
        { structure: Profil.Structure.FRANCE_TRAVAIL }
      )
    if (!utilisateur) {
      return failure(new NonTrouveError('Jeune', command.idAuthentification))
    }

    if (dispositifChange) {
      rootLogger.info(
        {
          context: CONTEXT_LOG,
          event: { action: 'dispositif_ft_changed', outcome: 'success' },
          labels: {
            jeune_id: utilisateur.id,
            ancien_dispositif: autreDispositif(command.dispositif),
            nouveau_dispositif: command.dispositif
          }
        },
        'dispositif_ft_changed'
      )
    }

    return success(queryModelFromUtilisateur(utilisateur))
  }

  async authorize(): Promise<Result> {
    return emptySuccess()
  }

  async monitor(): Promise<void> {
    return
  }
}

// Le changement n'a lieu qu'entre les deux dispositifs non accompagnés.
function autreDispositif(
  dispositif: DispositifNonAccompagne
): DispositifNonAccompagne {
  return dispositif === Profil.Dispositif.DEMANDEUR_D_EMPLOI
    ? Profil.Dispositif.ESPACE_CANDIDAT
    : Profil.Dispositif.DEMANDEUR_D_EMPLOI
}
