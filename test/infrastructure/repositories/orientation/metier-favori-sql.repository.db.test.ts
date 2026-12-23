import { randomUUID } from 'crypto'
import { DateTime } from 'luxon'
import { Exploration } from 'src/domain/orientation/exploration'
import { Profil } from 'src/domain/profil'
import { ExplorationSqlRepository } from 'src/infrastructure/repositories/orientation/exploration-sql.repository.db'
import { MetierFavoriSqlRepository } from 'src/infrastructure/repositories/orientation/metier-favori-sql.repository.db'
import { ConseillerSqlModel } from 'src/infrastructure/sequelize/models/conseiller.sql-model'
import { JeuneInviteSqlModel } from 'src/infrastructure/sequelize/models/jeune-invite.sql-model'
import { JeuneSqlModel } from 'src/infrastructure/sequelize/models/jeune.sql-model'
import { OrientationPropositionSqlModel } from 'src/infrastructure/sequelize/models/orientation-proposition.sql-model'
import { ReferentielRomeFicheMetierSqlModel } from 'src/infrastructure/sequelize/models/referentiel-rome-fiche-metier.sql-model'
import { unConseillerDto } from 'test/fixtures/sql-models/conseiller.sql-model'
import { unJeuneDto } from 'test/fixtures/sql-models/jeune.sql-model'
import { unJeuneInviteDto } from 'test/fixtures/sql-models/jeune-invite.sql-model'
import { uneFicheMetierRomeDto } from 'test/fixtures/sql-models/referentiel-rome.sql-model'
import { uneDatetime } from 'test/fixtures/date.fixture'
import { unProfilInvite, unProfilMilo } from 'test/fixtures/profil.fixture'
import { expect } from 'test/utils'
import {
  DatabaseForTesting,
  getDatabase
} from 'test/utils/database-for-testing'

const maintenant = uneDatetime()
const CODES_ROME = ['A1101', 'B1101', 'C1101']

describe('MetierFavoriSqlRepository', () => {
  let database: DatabaseForTesting
  let explorationRepository: ExplorationSqlRepository
  let repository: MetierFavoriSqlRepository

  before(async () => {
    database = getDatabase()
  })

  beforeEach(async () => {
    await database.cleanPG()
    explorationRepository = new ExplorationSqlRepository(database.sequelize)
    repository = new MetierFavoriSqlRepository()

    await ConseillerSqlModel.creer(unConseillerDto())
    await JeuneSqlModel.creer(unJeuneDto({ id: 'jeune-1' }))
    await JeuneSqlModel.creer(
      unJeuneDto({ id: 'jeune-2', idAuthentification: 'sub-2' })
    )
    await JeuneInviteSqlModel.creer(unJeuneInviteDto({ id: 'invite-1' }))
    for (const codeRome of CODES_ROME) {
      await ReferentielRomeFicheMetierSqlModel.create(
        uneFicheMetierRomeDto({ codeRome })
      )
    }
  })

  async function creerExploration(
    {
      idJeune = 'jeune-1',
      profil = unProfilMilo(Profil.Dispositif.CEJ),
      dateCreation = maintenant.minus({ days: 30 })
    }: { idJeune?: string; profil?: Profil; dateCreation?: DateTime } = {},
    resultat?: { codesRetenus: string[]; date: DateTime }
  ): Promise<Exploration> {
    const exploration: Exploration = {
      id: randomUUID(),
      idJeune,
      profil,
      versionAlgo: 'v0',
      nbCandidates: 120,
      entrees: { codesCentreInteret: ['1', '2', '3'] },
      dateCreation,
      propositions: CODES_ROME.map((codeRome, index) => ({
        id: randomUUID(),
        ordre: index + 1,
        codeRome,
        dateMajFiche: maintenant,
        raisons: ['1']
      }))
    }
    await explorationRepository.save({
      ...exploration,
      propositions: [...exploration.propositions].reverse()
    })
    if (!resultat) return exploration

    const retenues = exploration.propositions.filter(({ codeRome }) =>
      resultat.codesRetenus.includes(codeRome)
    )
    const cloturee = Exploration.cloturer(exploration, retenues, resultat.date)
    await explorationRepository.sauvegarderResultat(cloturee)
    return cloturee
  }

  async function codesFavoris(idJeune: string): Promise<string[]> {
    const favoris = await repository.recupererDuJeune(idJeune)
    return favoris.map(({ codeRome }) => codeRome)
  }

  describe('recupererDuJeune', () => {
    it("renvoie les métiers retenus de l'exploration terminée, dans l'ordre des cartes", async () => {
      // Given
      const dateResultat = maintenant.minus({ days: 1 })
      const exploration = await creerExploration(undefined, {
        codesRetenus: ['C1101', 'A1101'],
        date: dateResultat
      })

      // When
      const favoris = await repository.recupererDuJeune('jeune-1')

      // Then
      expect(favoris).to.deep.equal([
        exploration.propositions[0],
        exploration.propositions[2]
      ])
      expect(favoris[0].dateFavori).to.deep.equal(dateResultat)
    })

    it('ne renvoie que les favoris de la dernière exploration terminée', async () => {
      // Given
      await creerExploration(
        { dateCreation: maintenant.minus({ days: 20 }) },
        {
          codesRetenus: ['A1101', 'B1101'],
          date: maintenant.minus({ days: 10 })
        }
      )
      await creerExploration(
        { dateCreation: maintenant.minus({ days: 5 }) },
        {
          codesRetenus: ['B1101', 'C1101'],
          date: maintenant.minus({ days: 2 })
        }
      )

      // When
      const codes = await codesFavoris('jeune-1')

      // Then
      expect(codes).to.deep.equal(['B1101', 'C1101'])
    })

    it("ne change pas quand une exploration plus récente n'est pas terminée", async () => {
      // Given
      await creerExploration(
        { dateCreation: maintenant.minus({ days: 20 }) },
        { codesRetenus: ['A1101'], date: maintenant.minus({ days: 10 }) }
      )
      await creerExploration({ dateCreation: maintenant.minus({ days: 1 }) })

      // When
      const codes = await codesFavoris('jeune-1')

      // Then
      expect(codes).to.deep.equal(['A1101'])
    })

    it("renvoie une liste vide quand la dernière exploration terminée n'a retenu aucun métier", async () => {
      // Given
      await creerExploration(
        { dateCreation: maintenant.minus({ days: 20 }) },
        { codesRetenus: ['A1101'], date: maintenant.minus({ days: 10 }) }
      )
      await creerExploration(
        { dateCreation: maintenant.minus({ days: 5 }) },
        { codesRetenus: [], date: maintenant.minus({ days: 2 }) }
      )

      // When
      const codes = await codesFavoris('jeune-1')

      // Then
      expect(codes).to.deep.equal([])
    })

    it("renvoie une liste vide quand aucune exploration n'est terminée", async () => {
      // Given
      await creerExploration()

      // When
      const codes = await codesFavoris('jeune-1')

      // Then
      expect(codes).to.deep.equal([])
    })

    it("ne renvoie pas les favoris d'un autre jeune", async () => {
      // Given
      await creerExploration(
        { idJeune: 'jeune-2' },
        { codesRetenus: ['A1101'], date: maintenant }
      )

      // When
      const codes = await codesFavoris('jeune-1')

      // Then
      expect(codes).to.deep.equal([])
    })

    it("renvoie les favoris d'un invité, puis du jeune après rattachement", async () => {
      // Given
      await creerExploration(
        { idJeune: 'invite-1', profil: unProfilInvite() },
        { codesRetenus: ['B1101'], date: maintenant }
      )

      // When - Then
      expect(await codesFavoris('invite-1')).to.deep.equal(['B1101'])
      expect(await codesFavoris('jeune-1')).to.deep.equal([])

      await explorationRepository.rattacherAuJeune('invite-1', 'jeune-1')
      expect(await codesFavoris('jeune-1')).to.deep.equal(['B1101'])
    })
  })

  describe('retirer', () => {
    it('efface le favori de la dernière exploration terminée', async () => {
      // Given
      await creerExploration(
        { dateCreation: maintenant.minus({ days: 5 }) },
        {
          codesRetenus: ['A1101', 'B1101'],
          date: maintenant.minus({ days: 2 })
        }
      )

      // When
      await repository.retirer('jeune-1', 'A1101')

      // Then
      expect(await codesFavoris('jeune-1')).to.deep.equal(['B1101'])
    })

    it("ne touche pas aux favoris d'une exploration plus ancienne", async () => {
      // Given
      const ancienne = await creerExploration(
        { dateCreation: maintenant.minus({ days: 20 }) },
        { codesRetenus: ['A1101'], date: maintenant.minus({ days: 10 }) }
      )
      await creerExploration(
        { dateCreation: maintenant.minus({ days: 5 }) },
        { codesRetenus: ['A1101'], date: maintenant.minus({ days: 2 }) }
      )

      // When
      await repository.retirer('jeune-1', 'A1101')

      // Then
      expect(await codesFavoris('jeune-1')).to.deep.equal([])
      const ancienneSql = await OrientationPropositionSqlModel.findByPk(
        ancienne.propositions[0].id
      )
      expect(ancienneSql!.dateFavori).not.to.be.null()
    })

    it("ne touche pas aux favoris d'une exploration plus récente non terminée", async () => {
      // Given
      await creerExploration(
        { dateCreation: maintenant.minus({ days: 20 }) },
        { codesRetenus: ['A1101'], date: maintenant.minus({ days: 10 }) }
      )
      await creerExploration({ dateCreation: maintenant.minus({ days: 1 }) })

      // When
      await repository.retirer('jeune-1', 'A1101')

      // Then
      expect(await codesFavoris('jeune-1')).to.deep.equal([])
    })

    it("ne fait rien quand le code n'est pas un favori", async () => {
      // Given
      await creerExploration(undefined, {
        codesRetenus: ['A1101'],
        date: maintenant
      })

      // When
      await repository.retirer('jeune-1', 'B1101')
      await repository.retirer('jeune-1', 'Z9999')

      // Then
      expect(await codesFavoris('jeune-1')).to.deep.equal(['A1101'])
    })

    it("ne touche pas aux favoris d'un autre jeune", async () => {
      // Given
      await creerExploration(
        { idJeune: 'jeune-2' },
        { codesRetenus: ['A1101'], date: maintenant }
      )

      // When
      await repository.retirer('jeune-1', 'A1101')

      // Then
      expect(await codesFavoris('jeune-2')).to.deep.equal(['A1101'])
    })

    it("retire un favori d'invité rattaché au jeune", async () => {
      // Given
      await creerExploration(
        { idJeune: 'invite-1', profil: unProfilInvite() },
        { codesRetenus: ['A1101', 'B1101'], date: maintenant }
      )
      await explorationRepository.rattacherAuJeune('invite-1', 'jeune-1')

      // When
      await repository.retirer('jeune-1', 'A1101')

      // Then
      expect(await codesFavoris('jeune-1')).to.deep.equal(['B1101'])
    })
  })
})
