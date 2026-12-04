import { Inject, Injectable } from '@nestjs/common'
import { DateTime } from 'luxon'
import { JobHandler } from '../../../building-blocks/types/job-handler'
import { TIME_ZONE_EUROPE_PARIS } from '../../../config/configuration'
import { Planificateur, ProcessJobType } from '../../../domain/planificateur'
import { SuiviJob, SuiviJobServiceToken } from '../../../domain/suivi-job'
import { createSequelizeForAnalytics } from '../../../infrastructure/sequelize/connector-analytics'
import { DateService } from '../../../utils/date-service'
import { infosTablesAEAnnuelles } from './creer-tables-ae-annuelles'
import { migrerLesVuesMensuelles } from './vues/3-0-migrate-schema'
import {
  chargerLesVuesDuMois,
  formaterMois,
  moisPrecedent
} from './vues/3-3-vues-mensuelles'

interface ResultatInitialisation {
  premierMois: string
  dernierMois: string
  nbMois: number
}

/**
 * Analytics pipeline — maintenance (hors chaîne quotidienne).
 * Recalcule les vues mensuelles de chaque mois complet, du premier mois de
 * evenement_engagement au mois précédent. Les années plus anciennes, dans les
 * tables annuelles, sont ignorées.
 * @see docs/ANALYTICS.md#initialiser-les-vues-mensuellesjobts
 * @analytics.trigger TASK_NAME=INITIALISER_LES_VUES_MENSUELLES (Scalingo)
 * @analytics.scope analytics_utilisateurs_mensuels, analytics_ae_mensuels, du premier mois de evenement_engagement au mois précédent
 */
@Injectable()
@ProcessJobType(Planificateur.JobType.INITIALISER_LES_VUES_MENSUELLES)
export class InitialiserLesVuesMensuellesJobHandler extends JobHandler {
  constructor(
    @Inject(SuiviJobServiceToken)
    suiviJobService: SuiviJob.Service,
    private readonly dateService: DateService
  ) {
    super(
      Planificateur.JobType.INITIALISER_LES_VUES_MENSUELLES,
      suiviJobService
    )
  }

  async handle(): Promise<SuiviJob> {
    let erreur: Error | undefined
    let resultat: ResultatInitialisation | undefined
    const maintenant = this.dateService.now()
    try {
      resultat = await this.chargerTousLesMois(maintenant)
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

  private async chargerTousLesMois(
    maintenant: DateTime
  ): Promise<ResultatInitialisation> {
    const premierMois = premierMoisDeLaTableCourante()
    const dernierMois = moisPrecedent(maintenant)
    const connexion = await createSequelizeForAnalytics()
    try {
      await migrerLesVuesMensuelles(connexion)
      let nbMois = 0
      for (
        let mois = premierMois;
        mois <= dernierMois;
        mois = mois.plus({ months: 1 })
      ) {
        this.logger.log(`Charger les vues mensuelles de ${formaterMois(mois)}`)
        await chargerLesVuesDuMois(connexion, mois)
        nbMois++
      }
      return {
        premierMois: formaterMois(premierMois),
        dernierMois: formaterMois(dernierMois),
        nbMois
      }
    } finally {
      await connexion.close()
    }
  }
}

function premierMoisDeLaTableCourante(): DateTime {
  const { depuisAnnee } = infosTablesAEAnnuelles.find(
    ({ suffix }) => suffix === ''
  )!
  return DateTime.fromObject(
    { year: depuisAnnee, month: 1 },
    { zone: TIME_ZONE_EUROPE_PARIS }
  )
}
