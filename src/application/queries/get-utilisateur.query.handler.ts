import { Inject, Injectable } from '@nestjs/common'
import {
  NonTraitableError,
  NonTraitableReason,
  NonTrouveError
} from '../../building-blocks/types/domain-error'
import { Query } from '../../building-blocks/types/query'
import { QueryHandler } from '../../building-blocks/types/query-handler'
import {
  Result,
  emptySuccess,
  failure,
  success
} from '../../building-blocks/types/result'
import {
  Authentification,
  AuthentificationRepositoryToken
} from '../../domain/authentification'
import { VerificationStatutFT } from '../../domain/jeune/verification-statut-ft'
import { Profil, TOUT_PROFIL } from '../../domain/profil'
import {
  UtilisateurAvecStatutFTQueryModel,
  queryModelAvecStatutFT
} from './query-models/authentification.query-model'

export interface GetUtilisateurQuery extends Query {
  idAuthentification: string
  typeUtilisateur: Authentification.Type
  profil: Profil
}

@Injectable()
export class GetUtilisateurQueryHandler extends QueryHandler<
  GetUtilisateurQuery,
  Result<UtilisateurAvecStatutFTQueryModel>
> {
  readonly profilsAutorises = TOUT_PROFIL

  constructor(
    @Inject(AuthentificationRepositoryToken)
    private readonly authentificationRepository: Authentification.Repository
  ) {
    super('GetUtilisateurQueryHandler')
  }

  async handle(
    query: GetUtilisateurQuery
  ): Promise<Result<UtilisateurAvecStatutFTQueryModel>> {
    let utilisateur = undefined

    switch (query.typeUtilisateur) {
      case Authentification.Type.JEUNE: {
        // Le dispositif d’un jeune peut changer : seule sa structure l’identifie.
        utilisateur =
          await this.authentificationRepository.getJeuneByStructureEtDispositifs(
            query.idAuthentification,
            { structure: query.profil.structure }
          )
        if (!utilisateur) {
          const jeuneRattacheMilo =
            await this.authentificationRepository.getJeuneMiloByIdAuthentificationPrecedent(
              query.idAuthentification
            )
          if (jeuneRattacheMilo) {
            return failure(
              new NonTraitableError(
                'Utilisateur',
                query.idAuthentification,
                NonTraitableReason.UTILISATEUR_RATTACHE_MILO
              )
            )
          }
        }
        break
      }
      case Authentification.Type.CONSEILLER: {
        utilisateur = await this.authentificationRepository.getConseiller(
          query.idAuthentification
        )
        // Le dispositif d’un conseiller peut changer : seule sa structure l’identifie.
        if (
          utilisateur &&
          utilisateur.profil.structure !== query.profil.structure
        ) {
          utilisateur = undefined
        }
        break
      }
    }

    if (!utilisateur) {
      return failure(
        new NonTrouveError('Utilisateur', query.idAuthentification)
      )
    }

    return success(
      queryModelAvecStatutFT(
        utilisateur,
        VerificationStatutFT.doitVerifierStatutFT(utilisateur)
      )
    )
  }

  async authorize(): Promise<Result> {
    return emptySuccess()
  }

  async monitor(): Promise<void> {
    return
  }
}
