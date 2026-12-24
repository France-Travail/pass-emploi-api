import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { DroitsInsuffisants } from '../../building-blocks/types/domain-error'
import { Query } from '../../building-blocks/types/query'
import { QueryHandler } from '../../building-blocks/types/query-handler'
import { failure, Result } from '../../building-blocks/types/result'
import { Authentification } from '../../domain/authentification'
import {
  MetierFavori,
  MetierFavoriRepositoryToken
} from '../../domain/orientation/metier-favori'
import {
  ReferentielRome,
  ReferentielRomeRepositoryToken
} from '../../domain/orientation/referentiel-rome'
import { estInvite, TOUT_PROFIL } from '../../domain/profil'
import { JeuneAuthorizer } from '../authorizers/jeune-authorizer'
import { JeuneInviteAuthorizer } from '../authorizers/jeune-invite-authorizer'
import { toMetiersOrientationQueryModel } from './query-mappers/orientation.query-mapper'
import { MetiersFavorisOrientationQueryModel } from './query-models/orientation.query-model'

export interface GetMetiersFavorisOrientationQuery extends Query {
  idJeune: string
}

@Injectable()
export class GetMetiersFavorisOrientationQueryHandler extends QueryHandler<
  GetMetiersFavorisOrientationQuery,
  MetiersFavorisOrientationQueryModel
> {
  readonly profilsAutorises = TOUT_PROFIL

  constructor(
    private readonly jeuneAuthorizer: JeuneAuthorizer,
    private readonly jeuneInviteAuthorizer: JeuneInviteAuthorizer,
    @Inject(MetierFavoriRepositoryToken)
    private readonly metierFavoriRepository: MetierFavori.Repository,
    @Inject(ReferentielRomeRepositoryToken)
    private readonly referentielRomeRepository: ReferentielRome.Repository,
    private readonly configService: ConfigService
  ) {
    super('GetMetiersFavorisOrientationQueryHandler')
  }

  async authorize(
    query: GetMetiersFavorisOrientationQuery,
    utilisateur: Authentification.Utilisateur
  ): Promise<Result> {
    if (!this.configService.get<boolean>('appJeuneActif')) {
      return failure(new DroitsInsuffisants())
    }

    if (estInvite(utilisateur.profil.structure)) {
      return this.jeuneInviteAuthorizer.autoriserLInvite(
        query.idJeune,
        utilisateur
      )
    }
    return this.jeuneAuthorizer.autoriserLeJeune(query.idJeune, utilisateur)
  }

  async handle(
    query: GetMetiersFavorisOrientationQuery
  ): Promise<MetiersFavorisOrientationQueryModel> {
    const favoris = await this.metierFavoriRepository.recupererDuJeune(
      query.idJeune
    )
    const fiches = await this.referentielRomeRepository.recupererFiches(
      favoris.map(({ codeRome }) => codeRome)
    )
    return { metiers: toMetiersOrientationQueryModel(favoris, fiches) }
  }

  async monitor(): Promise<void> {
    return
  }
}
