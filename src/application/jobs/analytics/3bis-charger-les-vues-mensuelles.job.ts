import { Inject, Injectable } from '@nestjs/common'
import { DateTime } from 'luxon'
import { JobHandler } from '../../../building-blocks/types/job-handler'
import { Planificateur, ProcessJobType } from '../../../domain/planificateur'
import { SuiviJob, SuiviJobServiceToken } from '../../../domain/suivi-job'
import { createSequelizeForAnalytics } from '../../../infrastructure/sequelize/connector-analytics'
import { DateService } from '../../../utils/date-service'
import { migrerLesVuesMensuelles } from './vues/3-0-migrate-schema'
import {
  chargerLesVuesDuMois,
  estDejaCharge,
  formaterMois,
  moisPrecedent,
  VolumetrieDuMois
} from './vues/3-3-vues-mensuelles'

interface ResultatChargement extends Partial<VolumetrieDuMois> {
  mois: string
  dejaCharge: boolean
}

/**
 * Analytics pipeline — step 3bis (quotidien, après le job 2).
 * Calcule le mois calendaire précédent (heure de Paris) s'il n'est pas encore
 * dans analytics_ae_mensuels : le calcul n'a lieu qu'une fois par mois, et une
 * nuit en échec est rattrapée la nuit suivante.
 * @see docs/ANALYTICS.md#3bis-charger-les-vues-mensuellesjobts
 * @analytics.trigger ajouterJob depuis ENRICHIR_EVENEMENTS_ANALYTICS, ou TASK_NAME=CHARGER_LES_VUES_MENSUELLES_ANALYTICS
 * @analytics.after ENRICHIR_EVENEMENTS_ANALYTICS
 * @analytics.tables_in evenement_engagement
 * @analytics.tables_out analytics_utilisateurs_mensuels, analytics_ae_mensuels
 */
@Injectable()
@ProcessJobType(Planificateur.JobType.CHARGER_LES_VUES_MENSUELLES_ANALYTICS)
export class ChargerLesVuesMensuellesJobHandler extends JobHandler {
  constructor(
    @Inject(SuiviJobServiceToken)
    suiviJobService: SuiviJob.Service,
    private readonly dateService: DateService
  ) {
    super(
      Planificateur.JobType.CHARGER_LES_VUES_MENSUELLES_ANALYTICS,
      suiviJobService
    )
  }

  async handle(): Promise<SuiviJob> {
    let erreur: Error | undefined
    let resultat: ResultatChargement | undefined
    const maintenant = this.dateService.now()
    try {
      resultat = await this.chargerLeMoisPrecedent(maintenant)
    } catch (e) {
      erreur = e
    }

    return {
      jobType: this.jobType,
      nbErreurs: 0,
      succes: !erreur,
      dateExecution: maintenant,
      tempsExecution: DateService.calculerTempsExecution(maintenant),
      resultat: resultat ?? {},
      ...(erreur && { erreur })
    }
  }

  private async chargerLeMoisPrecedent(
    maintenant: DateTime
  ): Promise<ResultatChargement> {
    const mois = moisPrecedent(maintenant)
    const connexion = await createSequelizeForAnalytics()
    try {
      await migrerLesVuesMensuelles(connexion)
      if (await estDejaCharge(connexion, mois)) {
        return { mois: formaterMois(mois), dejaCharge: true }
      }
      const volumetrie = await chargerLesVuesDuMois(connexion, mois)
      return { mois: formaterMois(mois), dejaCharge: false, ...volumetrie }
    } finally {
      await connexion.close()
    }
  }
}
