import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { Command } from '../../../building-blocks/types/command'
import { CommandHandler } from '../../../building-blocks/types/command-handler'
import { DroitsInsuffisants } from '../../../building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  Result
} from '../../../building-blocks/types/result'
import { Authentification } from '../../../domain/authentification'
import {
  MetierFavori,
  MetierFavoriRepositoryToken
} from '../../../domain/orientation/metier-favori'
import { estInvite, TOUT_PROFIL } from '../../../domain/profil'
import { JeuneAuthorizer } from '../../authorizers/jeune-authorizer'
import { JeuneInviteAuthorizer } from '../../authorizers/jeune-invite-authorizer'

export interface RetirerMetierFavoriOrientationCommand extends Command {
  idJeune: string
  codeRome: string
}

@Injectable()
export class RetirerMetierFavoriOrientationCommandHandler extends CommandHandler<
  RetirerMetierFavoriOrientationCommand,
  void
> {
  readonly profilsAutorises = TOUT_PROFIL

  constructor(
    private readonly jeuneAuthorizer: JeuneAuthorizer,
    private readonly jeuneInviteAuthorizer: JeuneInviteAuthorizer,
    @Inject(MetierFavoriRepositoryToken)
    private readonly metierFavoriRepository: MetierFavori.Repository,
    private readonly configService: ConfigService
  ) {
    super('RetirerMetierFavoriOrientationCommandHandler')
  }

  async authorize(
    command: RetirerMetierFavoriOrientationCommand,
    utilisateur: Authentification.Utilisateur
  ): Promise<Result> {
    if (!this.configService.get<boolean>('appJeuneActif')) {
      return failure(new DroitsInsuffisants())
    }

    if (estInvite(utilisateur.profil.structure)) {
      return this.jeuneInviteAuthorizer.autoriserLInvite(
        command.idJeune,
        utilisateur
      )
    }
    return this.jeuneAuthorizer.autoriserLeJeune(command.idJeune, utilisateur)
  }

  async handle(
    command: RetirerMetierFavoriOrientationCommand
  ): Promise<Result> {
    await this.metierFavoriRepository.retirer(command.idJeune, command.codeRome)
    return emptySuccess()
  }

  async monitor(): Promise<void> {
    return
  }
}
