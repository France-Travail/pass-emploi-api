import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { DateTime } from 'luxon'
import {
  AnalyseAntivirusPasTerminee,
  FichierMalveillant
} from '../../building-blocks/types/domain-error'
import { JobHandler } from '../../building-blocks/types/job-handler'
import { isFailure } from '../../building-blocks/types/result'
import { Chat, ChatRepositoryToken } from '../../domain/chat'
import {
  Fichier,
  FichierMetadata,
  FichierRepositoryToken
} from '../../domain/fichier'
import {
  Planificateur,
  PlanificateurRepositoryToken,
  ProcessJobType
} from '../../domain/planificateur'
import { SuiviJob, SuiviJobServiceToken } from '../../domain/suivi-job'
import { AntivirusClient } from '../../infrastructure/clients/antivirus-client'
import { DateService } from '../../utils/date-service'

const INTERVALLE_ESSAI_APRES_ERREUR_MINUTES = 15
const NB_ESSAIS_MAX_APRES_ERREUR =
  (24 * 60) / INTERVALLE_ESSAI_APRES_ERREUR_MINUTES

@Injectable()
@ProcessJobType(Planificateur.JobType.RECUPERER_ANALYSE_ANTIVIRUS)
export class RecupererAnalyseAntivirusJobHandler extends JobHandler<Planificateur.JobRecupererAnalyseAntivirus> {
  constructor(
    @Inject(FichierRepositoryToken)
    private readonly fichierRepository: Fichier.Repository,
    private readonly antivirusClient: AntivirusClient,
    @Inject(ChatRepositoryToken)
    private readonly chatRepository: Chat.Repository,
    @Inject(PlanificateurRepositoryToken)
    private readonly planificateurRepository: Planificateur.Repository,
    private readonly configService: ConfigService,
    private readonly dateService: DateService,
    @Inject(SuiviJobServiceToken)
    suiviJobService: SuiviJob.Service
  ) {
    super(Planificateur.JobType.RECUPERER_ANALYSE_ANTIVIRUS, suiviJobService)
  }

  async handle(
    job: Planificateur.Job<Planificateur.JobRecupererAnalyseAntivirus>
  ): Promise<SuiviJob> {
    const debut = this.dateService.now()
    const contenu = job.contenu!

    const fichierMetadata = await this.fichierRepository.getFichierMetadata(
      contenu.idFichier
    )
    if (!fichierMetadata)
      return this.buildSuiviErreur(debut, 'Fichier non trouvé')
    if (!fichierMetadata.idAnalyse)
      return this.buildSuiviErreur(debut, 'Analyse non trouvée')
    if (!fichierMetadata.idMessage)
      return this.buildSuiviErreur(debut, 'Message non trouvé')

    const resultat = await this.antivirusClient.recupererResultatAnalyse(
      fichierMetadata.idAnalyse
    )
    if (isFailure(resultat)) {
      if (resultat.error instanceof FichierMalveillant)
        return this.enregistrerFichierMalveillant(debut, fichierMetadata)

      if (resultat.error instanceof AnalyseAntivirusPasTerminee)
        return this.replanifierAnalyse(debut, job)

      return this.reessayerApresErreur(debut, job, fichierMetadata)
    }

    return this.enregistrerFichierSain(debut, fichierMetadata)
  }

  private async enregistrerFichierSain(
    debut: DateTime,
    { id, idCreateur, idMessage }: FichierMetadata
  ): Promise<SuiviJob> {
    await this.fichierRepository.marquerAnalyseSaine(id)
    await this.chatRepository.envoyerStatutAnalysePJ(
      idCreateur,
      idMessage!,
      Chat.StatutPJ.FICHIER_SAIN
    )
    return this.buildSuiviSucces(debut, 'Fichier sain')
  }

  private async enregistrerFichierMalveillant(
    debut: DateTime,
    { id, idCreateur, idMessage }: FichierMetadata
  ): Promise<SuiviJob> {
    await this.chatRepository.envoyerStatutAnalysePJ(
      idCreateur,
      idMessage!,
      Chat.StatutPJ.FICHIER_MALVEILLANT
    )
    await this.fichierRepository.softDelete(id)
    return this.buildSuiviSucces(debut, 'Fichier malveillant')
  }

  private async replanifierAnalyse(
    debut: DateTime,
    job: Planificateur.Job<Planificateur.JobRecupererAnalyseAntivirus>
  ): Promise<SuiviJob> {
    const intervalle = this.configService.get<number>(
      'jecliqueoupas.intervalleAnalyse'
    )
    const dateExecution = this.dateService.now().plus({ seconds: intervalle })
    await this.planificateurRepository.ajouterJob({
      ...job,
      dateExecution: dateExecution.toJSDate()
    })
    return this.buildSuiviSucces(
      debut,
      'Récupération résultat analyse replanifiée'
    )
  }

  private async reessayerApresErreur(
    debut: DateTime,
    job: Planificateur.Job<Planificateur.JobRecupererAnalyseAntivirus>,
    { id, idCreateur, idMessage }: FichierMetadata
  ): Promise<SuiviJob> {
    const nbEssaisApresErreur = (job.contenu!.nbEssaisApresErreur ?? 0) + 1

    if (nbEssaisApresErreur >= NB_ESSAIS_MAX_APRES_ERREUR) {
      await this.fichierRepository.softDelete(id)
      await this.chatRepository.envoyerStatutAnalysePJ(
        idCreateur,
        idMessage!,
        Chat.StatutPJ.ERREUR_ANALYSE
      )
      return this.buildSuiviErreur(
        debut,
        'Erreur API jecliqueoupas : analyse abandonnée'
      )
    }

    const dateExecution = this.dateService
      .now()
      .plus({ minutes: INTERVALLE_ESSAI_APRES_ERREUR_MINUTES })
    await this.planificateurRepository.ajouterJob({
      ...job,
      dateExecution: dateExecution.toJSDate(),
      contenu: { ...job.contenu!, nbEssaisApresErreur }
    })
    return this.buildSuiviSucces(
      debut,
      'Erreur API jecliqueoupas : récupération replanifiée'
    )
  }

  private buildSuiviErreur(date: DateTime, erreur: string): SuiviJob {
    return {
      jobType: this.jobType,
      nbErreurs: 1,
      succes: false,
      dateExecution: date,
      tempsExecution: DateService.calculerTempsExecution(date),
      resultat: { resultat: erreur }
    }
  }

  private buildSuiviSucces(date: DateTime, succes: string): SuiviJob {
    return {
      jobType: this.jobType,
      nbErreurs: 0,
      succes: true,
      dateExecution: date,
      tempsExecution: DateService.calculerTempsExecution(date),
      resultat: { resultat: succes }
    }
  }
}
