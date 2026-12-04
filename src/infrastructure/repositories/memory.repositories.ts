import { DateTime } from 'luxon'
import { Action } from '../../domain/action'
import { Conseiller } from '../../domain/conseiller'
import { Jeune } from '../../domain/jeune'

// Implémentations en mémoire des ports du domaine. Les remplacer par des repositories
// SQL ne touche ni au domaine ni aux handlers : seul le provider du module change.

export class ConseillerMemoryRepository implements Conseiller.Repository {
  private readonly conseillers: Map<string, Conseiller>

  constructor(conseillers: Conseiller[] = []) {
    this.conseillers = new Map(conseillers.map(c => [c.id, c]))
  }

  async get(id: string): Promise<Conseiller | undefined> {
    return this.conseillers.get(id)
  }
}

export class JeuneMemoryRepository implements Jeune.Repository {
  private readonly jeunes: Map<string, Jeune>

  constructor(jeunes: Jeune[] = []) {
    this.jeunes = new Map(jeunes.map(j => [j.id, j]))
  }

  async get(id: string): Promise<Jeune | undefined> {
    return this.jeunes.get(id)
  }
}

export class ActionMemoryRepository implements Action.Repository {
  private readonly actions: Map<string, Action>

  constructor(actions: Action[] = []) {
    this.actions = new Map(actions.map(a => [a.id, a]))
  }

  async get(id: string): Promise<Action | undefined> {
    return this.actions.get(id)
  }

  async findAllByJeune(idJeune: string): Promise<Action[]> {
    return [...this.actions.values()].filter(a => a.idJeune === idJeune)
  }

  async findAllAvecEcheanceEntre(
    debut: DateTime,
    fin: DateTime
  ): Promise<Action[]> {
    return [...this.actions.values()].filter(
      a => debut <= a.dateEcheance && a.dateEcheance <= fin
    )
  }

  async save(action: Action): Promise<void> {
    this.actions.set(action.id, action)
  }

  async delete(id: string): Promise<void> {
    this.actions.delete(id)
  }
}
