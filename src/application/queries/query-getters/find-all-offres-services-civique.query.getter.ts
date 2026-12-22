import { Injectable, Logger } from '@nestjs/common'
import { URLSearchParams } from 'url'
import { ErreurHttp } from '../../../building-blocks/types/domain-error'
import { failure, Result, success } from '../../../building-blocks/types/result'
import { Offre } from '../../../domain/offre/offre'
import { EngagementClient } from '../../../infrastructure/clients/engagement-client'
import {
  EngagementDto,
  OffreEngagementDto
} from '../../../infrastructure/repositories/offre/offre-service-civique-http.repository.db'
import { GetOffresEngagementQuery } from '../get-offres-engagement.query.handler'
import { OffreEngagementQueryModel } from '../query-models/service-civique.query-model'

const DEFAULT_PAGE = 1
const DEFAULT_LIMIT = 50

// Valeurs de « remote » de l'API Engagement
const MODALITES_A_DISTANCE = ['full', 'possible']
const MODALITES_SUR_PLACE = ['no', 'local']

export function estFaisableADistance(remote: string | undefined): boolean {
  return MODALITES_A_DISTANCE.includes(remote ?? '')
}

function versTableau(valeur: string | string[] | undefined): string[] {
  if (!valeur) return []
  return Array.isArray(valeur) ? valeur : [valeur]
}

@Injectable()
export class FindAllOffresServicesCiviqueQueryGetter {
  private logger: Logger

  constructor(private engagementClient: EngagementClient) {
    this.logger = new Logger('FindAllOffresServicesCiviqueQueryGetter')
  }

  async handle(
    query: GetOffresEngagementQuery
  ): Promise<Result<{ total: number; results: OffreEngagementQueryModel[] }>> {
    const typesMission = Offre.Engagement.versTypesMission(query.typeMission)
    try {
      const params = construireLesParams(query, typesMission)
      const response = await this.engagementClient.get<EngagementDto>(
        'v0/mission/search',
        params
      )

      const queryModels = response.data.hits
        .filter(({ deleted }) => !deleted)
        .map(dto => dtoToOffreEngagementQueryModel(dto, typesMission[0]))
      return success({
        total: response.data.total ?? queryModels.length,
        results: queryModels
      })
    } catch (e) {
      this.logger.error(e)
      if (e.response?.status >= 400 && e.response?.status < 500) {
        const erreur = new ErreurHttp(
          e.response.data?.message,
          e.response.status
        )
        return failure(erreur)
      }
      return failure(e)
    }
  }
}

function construireLesParams(
  criteres: GetOffresEngagementQuery,
  typesMission: Offre.Engagement.TypeMission[]
): URLSearchParams {
  const limiteAvecDefault = criteres.limit || DEFAULT_LIMIT
  const pageAvecDefault = criteres.page || DEFAULT_PAGE

  const params = new URLSearchParams()
  typesMission.forEach(typeMission =>
    params.append('type', Offre.Engagement.versTypeApiEngagement(typeMission))
  )
  params.append('limit', limiteAvecDefault.toString())
  params.append('skip', ((pageAvecDefault - 1) * limiteAvecDefault).toString())

  if (criteres.lat) {
    params.append('lat', criteres.lat.toString())
  }
  if (criteres.lon) {
    params.append('lon', criteres.lon.toString())
  }
  if (criteres.dateDeDebutMaximum) {
    params.append('startAt', `lt:${criteres.dateDeDebutMaximum}`)
  }
  if (criteres.dateDeDebutMinimum) {
    params.append('startAt', `gt:${criteres.dateDeDebutMinimum}`)
  }
  if (criteres.dateDeCreationMinimum) {
    params.append('createdAt', `gt:${criteres.dateDeCreationMinimum}`)
  }
  if (criteres.distance) {
    params.append('distance', `${criteres.distance}km`)
  }
  versTableau(criteres.domaine).forEach(domaine =>
    params.append('domain', domaine)
  )
  if (criteres.activite) {
    params.append('activity', criteres.activite)
  }
  if (criteres.aDistance !== undefined) {
    const modalites = criteres.aDistance
      ? MODALITES_A_DISTANCE
      : MODALITES_SUR_PLACE
    modalites.forEach(modalite => params.append('remote', modalite))
  }
  if (criteres.ouvertAuxMineurs) {
    params.append('openToMinors', 'yes')
  }
  if (criteres.accessiblePMR) {
    params.append('reducedMobilityAccessible', 'yes')
  }
  return params
}

function dtoToOffreEngagementQueryModel(
  dto: OffreEngagementDto,
  typeMissionRecherche: Offre.Engagement.TypeMission
): OffreEngagementQueryModel {
  return {
    id: dto._id,
    typeMission:
      Offre.Engagement.depuisTypeApiEngagement(dto.type) ??
      typeMissionRecherche,
    titre: dto.title,
    dateDeDebut: dto.startAt,
    domaine: dto.domain,
    ville: dto.city,
    organisation: dto.organizationName,
    aDistance: estFaisableADistance(dto.remote),
    rythme: dto.schedule ?? undefined,
    activite: dto.activity ?? undefined,
    localisation: dto.location && {
      latitude: dto.location.lat,
      longitude: dto.location.lon
    }
  }
}
