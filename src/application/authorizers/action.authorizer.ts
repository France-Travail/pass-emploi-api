import { Inject, Injectable } from '@nestjs/common'
import {
  DroitsInsuffisantsError,
  NonTrouveError
} from '../../building-blocks/domain-error'
import { emptySuccess, failure, Result } from '../../building-blocks/result'
import { Action, ActionRepositoryToken } from '../../domain/action'
import { Jeune, JeuneRepositoryToken } from '../../domain/jeune'
import { Utilisateur } from '../../domain/utilisateur'

// Règle d'accès unique pour les actions d'un jeune :
// - le jeune lui-même ;
// - son conseiller.
@Injectable()
export class ActionAuthorizer {
  constructor(
    @Inject(JeuneRepositoryToken)
    private readonly jeuneRepository: Jeune.Repository,
    @Inject(ActionRepositoryToken)
    private readonly actionRepository: Action.Repository
  ) {}

  async autoriserPourLeJeune(
    idJeune: string,
    utilisateur: Utilisateur
  ): Promise<Result> {
    if (utilisateur.type === Utilisateur.Type.JEUNE) {
      return utilisateur.id === idJeune
        ? emptySuccess()
        : failure(new DroitsInsuffisantsError())
    }

    const jeune = await this.jeuneRepository.get(idJeune)
    // Jeune inexistant ou suivi par un autre conseiller : même réponse,
    // pour ne pas révéler l'existence d'un jeune hors du portefeuille.
    return jeune?.idConseiller === utilisateur.id
      ? emptySuccess()
      : failure(new DroitsInsuffisantsError())
  }

  async autoriserPourLAction(
    idAction: string,
    utilisateur: Utilisateur
  ): Promise<Result> {
    const action = await this.actionRepository.get(idAction)
    if (!action) return failure(new NonTrouveError('Action', idAction))
    return this.autoriserPourLeJeune(action.idJeune, utilisateur)
  }
}
