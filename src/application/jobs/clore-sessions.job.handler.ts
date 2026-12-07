import { Inject, Injectable } from '@nestjs/common'
import { DateService } from 'src/utils/date-service'
import { JobHandler } from '../../building-blocks/types/job-handler'
import {
  SessionMilo,
  SessionMiloRepositoryToken
} from '../../domain/milo/session.milo'
import { Planificateur, ProcessJobType } from '../../domain/planificateur'
import { SuiviJob, SuiviJobServiceToken } from '../../domain/suivi-job'

@Injectable()
@ProcessJobType(Planificateur.JobType.CLORE_SESSIONS)
export class CloreSessionsJobHandler extends JobHandler<Planificateur.JobCloreSessions> {
  constructor(
    private readonly dateService: DateService,
    @Inject(SessionMiloRepositoryToken)
    private readonly sessionMiloRepository: SessionMilo.Repository,
    @Inject(SuiviJobServiceToken)
    suiviJobService: SuiviJob.Service
  ) {
    super(Planificateur.JobType.CLORE_SESSIONS, suiviJobService)
  }

  async handle({
    contenu
  }: Planificateur.Job<Planificateur.JobCloreSessions>): Promise<SuiviJob> {
    const debutExecutionJob = this.dateService.now()

    const resultat = await this.sessionMiloRepository.clore(
      contenu!.idsSessions,
      contenu!.idStructureMilo,
      { dateCloture: contenu!.dateCloture, dateModification: debutExecutionJob }
    )

    return {
      jobType: this.jobType,
      dateExecution: debutExecutionJob,
      succes: true,
      resultat,
      nbErreurs: 0,
      tempsExecution: DateService.calculerTempsExecution(debutExecutionJob)
    }
  }
}
