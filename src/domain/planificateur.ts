export const PlanificateurRepositoryToken = 'Planificateur.Repository'

// File de jobs partagée entre le process web et le process worker (Redis).
export namespace Planificateur {
  export enum JobType {
    RAPPELS_ACTIONS = 'RAPPELS_ACTIONS'
  }

  export interface Job {
    type: JobType
  }

  export interface CronJob extends Job {
    // Expression cron, évaluée à l'heure de Paris.
    expression: string
  }

  export type Handler = (job: Job) => Promise<void>

  export interface Repository {
    ajouterCronJob(cronJob: CronJob): Promise<void>
    subscribe(handler: Handler): void
  }
}
