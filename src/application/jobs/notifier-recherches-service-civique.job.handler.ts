import { Inject, Injectable } from '@nestjs/common'
import { DateTime } from 'luxon'
import { JobHandler } from '../../building-blocks/types/job-handler'
import { isFailure } from '../../building-blocks/types/result'
import { ConfigurationApplication } from '../../domain/jeune/configuration-application'
import { JeuneConfigurationApplicationRepositoryToken } from '../../domain/jeune/jeune'
import { Notification } from '../../domain/notification/notification'
import { Offre } from '../../domain/offre/offre'
import {
  Recherche,
  RecherchesRepositoryToken
} from '../../domain/offre/recherche/recherche'
import { Planificateur, ProcessJobType } from '../../domain/planificateur'
import { SuiviJob, SuiviJobServiceToken } from '../../domain/suivi-job'
import { DateService } from '../../utils/date-service'
import { FindAllOffresServicesCiviqueQueryGetter } from '../queries/query-getters/find-all-offres-services-civique.query.getter'
import { OffreEngagementQueryModel } from '../queries/query-models/service-civique.query-model'

const PAGINATION_NOMBRE_DE_RECHERCHES_MAXIMUM = 100
const PAGINATION_NOMBRE_D_OFFRES_MAXIMUM = 1000

@Injectable()
@ProcessJobType(Planificateur.JobType.NOUVELLES_OFFRES_SERVICE_CIVIQUE)
export class NotifierRecherchesServiceCiviqueJobHandler extends JobHandler {
  constructor(
    @Inject(RecherchesRepositoryToken)
    private readonly rechercheRepository: Recherche.Repository,
    @Inject(JeuneConfigurationApplicationRepositoryToken)
    private readonly jeuneConfigurationApplicationRepository: ConfigurationApplication.Repository,
    private readonly notificationService: Notification.Service,
    private readonly findAllOffresServicesCiviqueQueryGetter: FindAllOffresServicesCiviqueQueryGetter,
    private readonly dateService: DateService,
    @Inject(SuiviJobServiceToken)
    suiviJobService: SuiviJob.Service
  ) {
    super(
      Planificateur.JobType.NOUVELLES_OFFRES_SERVICE_CIVIQUE,
      suiviJobService
    )
  }

  async handle(): Promise<SuiviJob> {
    const stats = {
      nombreDeNouvellesOffres: 0,
      recherchesCorrespondantes: 0,
      typesDeMissionEnEchec: [] as Offre.Engagement.TypeMission[]
    }
    const maintenant = this.dateService.now()
    const suivi: SuiviJob = {
      jobType: this.jobType,
      nbErreurs: 0,
      succes: false,
      dateExecution: maintenant,
      tempsExecution: 0,
      resultat: {}
    }

    // On récupère les nouvelles offres depuis hier en considérant que le job tourne une fois par jour
    const hier = maintenant.minus({ day: 1 })
    for (const typeMission of Object.values(Offre.Engagement.TypeMission)) {
      const result = await this.findAllOffresServicesCiviqueQueryGetter.handle({
        typeMission,
        page: 1,
        limit: PAGINATION_NOMBRE_D_OFFRES_MAXIMUM,
        dateDeCreationMinimum: hier.toISO()
      })

      if (isFailure(result)) {
        this.logger.error(
          `Recherche des missions ${typeMission} impossible : ${result.error.message}`
        )
        suivi.nbErreurs++
        stats.typesDeMissionEnEchec.push(typeMission)
        continue
      }

      stats.nombreDeNouvellesOffres += result.data.results.length

      for (const offre of result.data.results) {
        await this.notifierLesRecherchesCorrespondantes(
          offre,
          maintenant,
          stats,
          suivi
        )
      }
    }

    return {
      ...suivi,
      succes: stats.typesDeMissionEnEchec.length === 0,
      tempsExecution: DateService.calculerTempsExecution(maintenant),
      resultat: stats
    }
  }

  private async notifierLesRecherchesCorrespondantes(
    offre: OffreEngagementQueryModel,
    maintenant: DateTime,
    stats: { recherchesCorrespondantes: number },
    suivi: SuiviJob
  ): Promise<void> {
    if (!offre.localisation) {
      this.logger.warn(`L'offre ${offre.id} n'a pas de localisation`)
      return
    }

    let toutesLesRecherchesOntEteAnalysees = false
    let offset = 0
    while (!toutesLesRecherchesOntEteAnalysees) {
      const depuisMinuit = maintenant.set({ hour: 0, minute: 0, second: 0 })
      const criteres: Recherche.ServiceCivique = {
        typeMission: offre.typeMission,
        domaine: offre.domaine,
        lat: offre.localisation.latitude,
        lon: offre.localisation.longitude,
        dateDeDebutMinimum: offre.dateDeDebut
      }
      const recherches =
        await this.rechercheRepository.trouverLesRecherchesServicesCiviques(
          criteres,
          PAGINATION_NOMBRE_DE_RECHERCHES_MAXIMUM,
          offset,
          depuisMinuit
        )

      if (recherches.length < PAGINATION_NOMBRE_DE_RECHERCHES_MAXIMUM) {
        toutesLesRecherchesOntEteAnalysees = true
      }

      if (recherches.length) {
        stats.recherchesCorrespondantes += recherches.length
        const promises = await Promise.allSettled(
          recherches.map((recherche: Recherche) =>
            this.notifierEtMettreAJourLaDateDeRecherche(recherche, maintenant)
          )
        )

        promises.forEach(promise => {
          if (promise.status === 'rejected') {
            suivi.nbErreurs++
            this.logger.error(promise.reason)
          }
        })
      }

      offset += PAGINATION_NOMBRE_DE_RECHERCHES_MAXIMUM
    }
  }

  async notifierEtMettreAJourLaDateDeRecherche(
    recherche: Recherche,
    date: DateTime
  ): Promise<void> {
    const configuration =
      await this.jeuneConfigurationApplicationRepository.get(recherche.idJeune)

    await this.rechercheRepository.update({
      ...recherche,
      dateDerniereRecherche: date,
      etat: Recherche.Etat.SUCCES
    })

    await this.notificationService.notifierNouvellesOffres(
      recherche,
      configuration
    )
  }
}
