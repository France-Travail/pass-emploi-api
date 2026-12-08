export const PlanificateurRepositoryToken = 'Planificateur.Repository'

export namespace Planificateur {
  export enum JobType {
    RAPPELS_ACTIONS = 'RAPPELS_ACTIONS'
  }

  export interface Job {
    type: JobType
  }

  export interface CronJob extends Job {
    expression: string
  }

  export type Handler = (job: Job) => Promise<void>

  export interface Repository {
    ajouterCronJob(cronJob: CronJob): Promise<void>
    subscribe(handler: Handler): void
  }
}
