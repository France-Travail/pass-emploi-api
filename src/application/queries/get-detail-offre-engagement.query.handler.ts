import { Injectable } from '@nestjs/common'
import {
  ErreurHttp,
  NonTrouveError
} from '../../building-blocks/types/domain-error'
import { Query } from '../../building-blocks/types/query'
import { QueryHandler } from '../../building-blocks/types/query-handler'
import {
  emptySuccess,
  failure,
  isSuccess,
  Result,
  success
} from '../../building-blocks/types/result'
import { Authentification } from '../../domain/authentification'
import { Evenement, EvenementService } from '../../domain/evenement'
import { Offre } from '../../domain/offre/offre'
import { TOUT_PROFIL } from '../../domain/profil'
import { EngagementClient } from '../../infrastructure/clients/engagement-client'
import {
  DetailOffreEngagementDto,
  OffreEngagementDto
} from '../../infrastructure/repositories/offre/offre-service-civique-http.repository.db'
import { estUneMissionDeServiceCivique } from './get-offres-engagement.query.handler'
import { estFaisableADistance } from './query-getters/find-all-offres-services-civique.query.getter'
import { DetailOffreEngagementQueryModel } from './query-models/service-civique.query-model'

export interface GetDetailOffreEngagementQuery extends Query {
  idOffre: string
}

@Injectable()
export class GetDetailOffreEngagementQueryHandler extends QueryHandler<
  GetDetailOffreEngagementQuery,
  Result<DetailOffreEngagementQueryModel>
> {
  readonly profilsAutorises = TOUT_PROFIL

  constructor(
    private readonly engagementClient: EngagementClient,
    private readonly evenementService: EvenementService
  ) {
    super('GetDetailOffreEngagementQueryHandler')
  }

  async handle(
    query: GetDetailOffreEngagementQuery
  ): Promise<Result<DetailOffreEngagementQueryModel>> {
    try {
      const response =
        await this.engagementClient.get<DetailOffreEngagementDto>(
          `v0/mission/${query.idOffre}`
        )
      return success(dtoToDetailOffreEngagementQueryModel(response.data.data))
    } catch (e) {
      this.logger.error(e)
      if (e.response?.status >= 400 && e.response?.status < 500) {
        if (e.response?.status == 404) {
          const erreur = new NonTrouveError('OffreEngagement', query.idOffre)
          return failure(erreur)
        } else {
          const erreur = new ErreurHttp(
            e.response.data?.message,
            e.response.status
          )
          return failure(erreur)
        }
      }
      return failure(e)
    }
  }

  async authorize(): Promise<Result> {
    return emptySuccess()
  }

  async monitor(
    utilisateur: Authentification.Utilisateur,
    _query: GetDetailOffreEngagementQuery,
    result?: Result<DetailOffreEngagementQueryModel>
  ): Promise<void> {
    if (Authentification.estConseiller(utilisateur.type)) {
      const typeMission =
        result && isSuccess(result) ? result.data.typeMission : undefined
      await this.evenementService.creer(
        estUneMissionDeServiceCivique(typeMission)
          ? Evenement.Code.OFFRE_SERVICE_CIVIQUE_AFFICHE
          : Evenement.Code.OFFRE_ENGAGEMENT_AFFICHEE,
        utilisateur
      )
    }
  }
}

function dtoToDetailOffreEngagementQueryModel(
  dto: OffreEngagementDto
): DetailOffreEngagementQueryModel {
  return {
    id: dto._id,
    typeMission: Offre.Engagement.depuisTypeApiEngagement(dto.type),
    titre: dto.title,
    dateDeDebut: dto.startAt,
    dateDeFin: dto.endAt,
    domaine: dto.domain,
    ville: dto.city,
    organisation: dto.organizationName,
    lienAnnonce: dto.applicationUrl,
    urlOrganisation: dto.organizationUrl,
    adresseMission: dto.address,
    adresseOrganisation: dto.organizationFullAddress,
    codeDepartement: dto.departmentCode,
    description: dto.description,
    codePostal: dto.postalCode,
    descriptionOrganisation: dto.organizationDescription,
    aDistance: estFaisableADistance(dto.remote),
    rythme: dto.schedule ?? undefined,
    activite: dto.activity ?? undefined,
    nombrePlaces: dto.places ?? undefined,
    prerequis: dto.requirements ?? [],
    publicsAides: dto.audience ?? [],
    ouvertAuxMineurs: versBooleen(dto.openToMinors),
    accessiblePMR: versBooleen(dto.reducedMobilityAccessible),
    indemnisation:
      typeof dto.compensationAmount === 'number'
        ? {
            montant: dto.compensationAmount,
            montantMax: dto.compensationAmountMax ?? undefined,
            unite: dto.compensationUnit ?? undefined,
            type: dto.compensationType ?? undefined
          }
        : undefined
  }
}

// L'API Engagement renvoie "yes" / "no", ou null quand l'information manque
function versBooleen(valeur: string | null | undefined): boolean | undefined {
  if (valeur === 'yes') return true
  if (valeur === 'no') return false
  return undefined
}
