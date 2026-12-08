import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { NonTrouveError } from '../../building-blocks/types/domain-error'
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
import {
  VerificationStatutFT,
  VerificationStatutFTRepositoryToken
} from '../../domain/jeune/verification-statut-ft'
import {
  estDispositifNonAccompagne,
  estFranceTravail,
  Profil,
  TOUT_PROFIL
} from '../../domain/profil'
import { DateService } from '../../utils/date-service'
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
    private readonly authentificationRepository: Authentification.Repository,
    @Inject(VerificationStatutFTRepositoryToken)
    private readonly verificationStatutFTRepository: VerificationStatutFT.Repository,
    private readonly configService: ConfigService,
    private readonly dateService: DateService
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
        await this.doitVerifierStatutFT(utilisateur)
      )
    )
  }

  // Aucune lecture supplémentaire hors jeune FT non accompagné (vu du profil)
  private async doitVerifierStatutFT(
    utilisateur: Authentification.Utilisateur
  ): Promise<boolean> {
    if (
      !this.configService.get('features')?.verificationStatutFT ||
      !Authentification.estJeune(utilisateur.type) ||
      !estFranceTravail(utilisateur.profil.structure) ||
      !estDispositifNonAccompagne(utilisateur.profil.dispositif)
    ) {
      return false
    }

    const verification = await this.verificationStatutFTRepository.get(
      utilisateur.id
    )
    return (
      verification !== undefined &&
      VerificationStatutFT.doitVerifierStatutFT(
        verification,
        this.dateService.now()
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
