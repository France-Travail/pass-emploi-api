import { Injectable } from '@nestjs/common'
import { Query } from '../../building-blocks/types/query'
import { QueryHandler } from '../../building-blocks/types/query-handler'
import {
  emptySuccess,
  isFailure,
  Result,
  success
} from '../../building-blocks/types/result'
import { Authentification } from '../../domain/authentification'
import { Evenement, EvenementService } from '../../domain/evenement'
import { Offre } from '../../domain/offre/offre'
import { TOUT_PROFIL } from '../../domain/profil'
import { FindAllOffresServicesCiviqueQueryGetter } from './query-getters/find-all-offres-services-civique.query.getter'
import { OffresEngagementQueryModel } from './query-models/service-civique.query-model'

export interface GetOffresEngagementQuery extends Query {
  // Plusieurs types : le volontariat cherche sapeurs-pompiers et réserve
  // opérationnelle ensemble
  typeMission?: Offre.Engagement.TypeMission | Offre.Engagement.TypeMission[]
  page?: number
  limit?: number
  lat?: number
  lon?: number
  distance?: number
  dateDeDebutMinimum?: string
  dateDeDebutMaximum?: string
  domaine?: string | string[]
  activite?: string
  aDistance?: boolean
  ouvertAuxMineurs?: boolean
  accessiblePMR?: boolean
  dateDeCreationMinimum?: string
}

@Injectable()
export class GetOffresEngagementQueryHandler extends QueryHandler<
  GetOffresEngagementQuery,
  Result<OffresEngagementQueryModel>
> {
  readonly profilsAutorises = TOUT_PROFIL

  constructor(
    private readonly findAllOffresServicesCiviqueQueryGetter: FindAllOffresServicesCiviqueQueryGetter,
    private readonly evenementService: EvenementService
  ) {
    super('GetOffresEngagementQueryHandler')
  }

  async handle(
    query: GetOffresEngagementQuery
  ): Promise<Result<OffresEngagementQueryModel>> {
    const result =
      await this.findAllOffresServicesCiviqueQueryGetter.handle(query)

    if (isFailure(result)) {
      return result
    }

    const { total, results } = result.data
    return success({ pagination: { total }, results })
  }

  async authorize(): Promise<Result> {
    return emptySuccess()
  }

  async monitor(
    utilisateur: Authentification.Utilisateur,
    query: GetOffresEngagementQuery
  ): Promise<void> {
    await this.evenementService.creer(
      estUneMissionDeServiceCivique(query.typeMission)
        ? Evenement.Code.OFFRE_SERVICE_CIVIQUE_RECHERCHEE
        : Evenement.Code.OFFRE_ENGAGEMENT_RECHERCHEE,
      utilisateur
    )
  }
}

export function estUneMissionDeServiceCivique(
  typeMission:
    Offre.Engagement.TypeMission | Offre.Engagement.TypeMission[] | undefined
): boolean {
  return Offre.Engagement.versTypesMission(typeMission).every(
    type => type === Offre.Engagement.TypeMission.SERVICE_CIVIQUE
  )
}
