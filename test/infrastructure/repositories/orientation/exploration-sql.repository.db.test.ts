import { Exploration } from 'src/domain/orientation/exploration'
import { Profil } from 'src/domain/profil'
import { ExplorationSqlRepository } from 'src/infrastructure/repositories/orientation/exploration-sql.repository.db'
import { ConseillerSqlModel } from 'src/infrastructure/sequelize/models/conseiller.sql-model'
import { JeuneInviteSqlModel } from 'src/infrastructure/sequelize/models/jeune-invite.sql-model'
import { JeuneSqlModel } from 'src/infrastructure/sequelize/models/jeune.sql-model'
import { OrientationExplorationSqlModel } from 'src/infrastructure/sequelize/models/orientation-exploration.sql-model'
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
const ID_EXPLORATION = '11111111-1111-4111-8111-111111111111'
const ID_PROPOSITION_1 = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'
const ID_PROPOSITION_2 = 'aaaaaaaa-2222-4222-8222-aaaaaaaaaaaa'

describe('ExplorationSqlRepository', () => {
  let database: DatabaseForTesting
  let repository: ExplorationSqlRepository

  before(async () => {
    database = getDatabase()
  })

  beforeEach(async () => {
    await database.cleanPG()
    repository = new ExplorationSqlRepository(database.sequelize)

    await ConseillerSqlModel.creer(unConseillerDto())
    await JeuneSqlModel.creer(unJeuneDto({ id: 'jeune-1' }))
    await JeuneSqlModel.creer(
      unJeuneDto({ id: 'jeune-2', idAuthentification: 'sub-2' })
    )
    await JeuneInviteSqlModel.creer(unJeuneInviteDto({ id: 'invite-1' }))
    await JeuneInviteSqlModel.creer(
      unJeuneInviteDto({ id: 'invite-2', idAuthentification: 'sub-invite-2' })
    )
    await ReferentielRomeFicheMetierSqlModel.create(
      uneFicheMetierRomeDto({ codeRome: 'A1101' })
    )
    await ReferentielRomeFicheMetierSqlModel.create(
      uneFicheMetierRomeDto({ codeRome: 'B1101' })
    )
  })

  function uneExploration(override: Partial<Exploration> = {}): Exploration {
    return {
      id: ID_EXPLORATION,
      idJeune: 'jeune-1',
      profil: unProfilMilo(Profil.Dispositif.CEJ),
      versionAlgo: 'v0',
      nbCandidates: 120,
      entrees: { codesCentreInteret: ['1', '2', '3'] },
      dateCreation: maintenant,
      propositions: [
        {
          id: ID_PROPOSITION_1,
          ordre: 1,
          codeRome: 'A1101',
          dateMajFiche: maintenant.minus({ days: 2 }),
          raisons: ['1', '2']
        },
        {
          id: ID_PROPOSITION_2,
          ordre: 2,
          codeRome: 'B1101',
          dateMajFiche: maintenant.minus({ days: 3 }),
          raisons: ['3']
        }
      ],
      ...override
    }
  }

  describe('save', () => {
    it("persiste l'exploration d'un jeune avec ses propositions", async () => {
      // When
      await repository.save(uneExploration())

      // Then
      const explorationSql =
        await OrientationExplorationSqlModel.findByPk(ID_EXPLORATION)
      expect(explorationSql!.idJeune).to.equal('jeune-1')
      expect(explorationSql!.idInvite).to.be.null()
      expect(explorationSql!.structure).to.equal(Profil.Structure.MILO)
      expect(explorationSql!.dispositif).to.equal(Profil.Dispositif.CEJ)
      expect(explorationSql!.versionAlgo).to.equal('v0')
      expect(explorationSql!.nbCandidates).to.equal(120)
      expect(explorationSql!.entrees).to.deep.equal({
        codesCentreInteret: ['1', '2', '3']
      })
      expect(explorationSql!.resultat).to.be.null()
      expect(explorationSql!.dateCreation).to.deep.equal(maintenant.toJSDate())
      const propositionSql =
        await OrientationPropositionSqlModel.findByPk(ID_PROPOSITION_1)
      expect(propositionSql!.idExploration).to.equal(ID_EXPLORATION)
      expect(propositionSql!.ordre).to.equal(1)
      expect(propositionSql!.codeRome).to.equal('A1101')
      expect(propositionSql!.dateMajFiche).to.deep.equal(
        maintenant.minus({ days: 2 }).toJSDate()
      )
      expect(propositionSql!.raisons).to.deep.equal(['1', '2'])
      expect(propositionSql!.decision).to.be.null()
      expect(propositionSql!.dateDecision).to.be.null()
    })

    it("persiste l'exploration d'un invité dans la colonne de l'invité", async () => {
      // When
      await repository.save(
        uneExploration({ idJeune: 'invite-1', profil: unProfilInvite() })
      )

      // Then
      const explorationSql =
        await OrientationExplorationSqlModel.findByPk(ID_EXPLORATION)
      expect(explorationSql!.idJeune).to.be.null()
      expect(explorationSql!.idInvite).to.equal('invite-1')
      expect(explorationSql!.structure).to.equal(Profil.Structure.INVITE)
      expect(explorationSql!.dispositif).to.be.null()
    })
  })

  describe('recupererDuJeune', () => {
    it("retrouve l'exploration d'un jeune avec ses propositions ordonnées", async () => {
      // Given
      const exploration = uneExploration()
      await repository.save({
        ...exploration,
        propositions: [...exploration.propositions].reverse()
      })

      // When
      const retrouvee = await repository.recupererDuJeune(
        ID_EXPLORATION,
        'jeune-1'
      )

      // Then
      expect(retrouvee).to.deep.equal(exploration)
    })

    it("retrouve l'exploration d'un invité par son identifiant", async () => {
      // Given
      const exploration = uneExploration({
        idJeune: 'invite-1',
        profil: unProfilInvite()
      })
      await repository.save(exploration)

      // When
      const retrouvee = await repository.recupererDuJeune(
        ID_EXPLORATION,
        'invite-1'
      )

      // Then
      expect(retrouvee).to.deep.equal(exploration)
    })

    it('retrouve les décisions déjà prises', async () => {
      // Given
      const dateDecision = maintenant.plus({ minutes: 5 })
      const exploration = uneExploration()
      exploration.propositions[0] = {
        ...exploration.propositions[0],
        decision: Exploration.Decision.AIME,
        dateDecision
      }
      await repository.save(exploration)

      // When
      const retrouvee = await repository.recupererDuJeune(
        ID_EXPLORATION,
        'jeune-1'
      )

      // Then
      expect(retrouvee!.propositions[0].decision).to.equal(
        Exploration.Decision.AIME
      )
      expect(retrouvee!.propositions[0].dateDecision).to.deep.equal(
        dateDecision
      )
      expect(retrouvee!.propositions[1]).to.deep.equal(
        exploration.propositions[1]
      )
    })

    it("ne retrouve pas l'exploration d'un autre jeune", async () => {
      // Given
      await repository.save(uneExploration())

      // When
      const retrouvee = await repository.recupererDuJeune(
        ID_EXPLORATION,
        'jeune-2'
      )

      // Then
      expect(retrouvee).to.be.undefined()
    })

    it("ne retrouve pas l'exploration d'un autre invité", async () => {
      // Given
      await repository.save(
        uneExploration({ idJeune: 'invite-1', profil: unProfilInvite() })
      )

      // When
      const retrouvee = await repository.recupererDuJeune(
        ID_EXPLORATION,
        'invite-2'
      )

      // Then
      expect(retrouvee).to.be.undefined()
    })

    it("ne retrouve pas une exploration qui n'existe pas", async () => {
      // When
      const retrouvee = await repository.recupererDuJeune(
        ID_EXPLORATION,
        'jeune-1'
      )

      // Then
      expect(retrouvee).to.be.undefined()
    })
  })

  describe('sauvegarderDecision', () => {
    it('enregistre la décision et sa date sur la proposition', async () => {
      // Given
      const exploration = uneExploration()
      await repository.save(exploration)
      const dateDecision = maintenant.plus({ minutes: 5 })

      // When
      await repository.sauvegarderDecision({
        ...exploration.propositions[0],
        decision: Exploration.Decision.PASSE,
        dateDecision
      })

      // Then
      const propositionSql =
        await OrientationPropositionSqlModel.findByPk(ID_PROPOSITION_1)
      expect(propositionSql!.decision).to.equal(Exploration.Decision.PASSE)
      expect(propositionSql!.dateDecision).to.deep.equal(
        dateDecision.toJSDate()
      )
      const autreSql =
        await OrientationPropositionSqlModel.findByPk(ID_PROPOSITION_2)
      expect(autreSql!.decision).to.be.null()
    })

    it('remplace une décision précédente', async () => {
      // Given
      const exploration = uneExploration()
      exploration.propositions[0] = {
        ...exploration.propositions[0],
        decision: Exploration.Decision.AIME,
        dateDecision: maintenant
      }
      await repository.save(exploration)
      const dateDecision = maintenant.plus({ minutes: 5 })

      // When
      await repository.sauvegarderDecision({
        ...exploration.propositions[0],
        decision: Exploration.Decision.PASSE,
        dateDecision
      })

      // Then
      const propositionSql =
        await OrientationPropositionSqlModel.findByPk(ID_PROPOSITION_1)
      expect(propositionSql!.decision).to.equal(Exploration.Decision.PASSE)
      expect(propositionSql!.dateDecision).to.deep.equal(
        dateDecision.toJSDate()
      )
    })
  })

  describe('sauvegarderResultat', () => {
    it("enregistre le résultat de l'exploration et la date de favori des métiers retenus", async () => {
      // Given
      const exploration = uneExploration()
      await repository.save(exploration)
      const dateResultat = maintenant.plus({ minutes: 10 })

      // When
      const ecrit = await repository.sauvegarderResultat(
        Exploration.cloturer(
          exploration,
          [exploration.propositions[1]],
          dateResultat
        )
      )

      // Then
      expect(ecrit).to.be.true()
      const explorationSql =
        await OrientationExplorationSqlModel.findByPk(ID_EXPLORATION)
      expect(explorationSql!.resultat).to.deep.equal({
        idsPropositions: [ID_PROPOSITION_2]
      })
      expect(explorationSql!.dateResultat).to.deep.equal(
        dateResultat.toJSDate()
      )
      const retenueSql =
        await OrientationPropositionSqlModel.findByPk(ID_PROPOSITION_2)
      expect(retenueSql!.dateFavori).to.deep.equal(dateResultat.toJSDate())
      const autreSql =
        await OrientationPropositionSqlModel.findByPk(ID_PROPOSITION_1)
      expect(autreSql!.dateFavori).to.be.null()
    })

    it("relit le résultat et les favoris à l'identique", async () => {
      // Given
      const exploration = uneExploration()
      await repository.save(exploration)
      const explorationCloturee = Exploration.cloturer(
        exploration,
        [exploration.propositions[0]],
        maintenant.plus({ minutes: 10 })
      )

      // When
      await repository.sauvegarderResultat(explorationCloturee)

      // Then
      const retrouvee = await repository.recupererDuJeune(
        ID_EXPLORATION,
        'jeune-1'
      )
      expect(retrouvee).to.deep.equal(explorationCloturee)
    })

    it("n'écrit rien quand l'exploration n'a pas de résultat", async () => {
      // Given
      const exploration = uneExploration()
      await repository.save(exploration)

      // When
      const ecrit = await repository.sauvegarderResultat(exploration)

      // Then
      expect(ecrit).to.be.false()
      const explorationSql =
        await OrientationExplorationSqlModel.findByPk(ID_EXPLORATION)
      expect(explorationSql!.resultat).to.be.null()
      expect(explorationSql!.dateResultat).to.be.null()
    })

    it("n'écrit pas un second résultat sur une exploration déjà clôturée", async () => {
      // Given
      const exploration = uneExploration()
      await repository.save(exploration)
      const dateResultat = maintenant.plus({ minutes: 10 })
      await repository.sauvegarderResultat(
        Exploration.cloturer(
          exploration,
          [exploration.propositions[1]],
          dateResultat
        )
      )

      // When
      const ecrit = await repository.sauvegarderResultat(
        Exploration.cloturer(
          exploration,
          [exploration.propositions[0]],
          dateResultat.plus({ minutes: 1 })
        )
      )

      // Then
      expect(ecrit).to.be.false()
      const explorationSql =
        await OrientationExplorationSqlModel.findByPk(ID_EXPLORATION)
      expect(explorationSql!.resultat).to.deep.equal({
        idsPropositions: [ID_PROPOSITION_2]
      })
      expect(explorationSql!.dateResultat).to.deep.equal(
        dateResultat.toJSDate()
      )
      const retenueSql =
        await OrientationPropositionSqlModel.findByPk(ID_PROPOSITION_2)
      expect(retenueSql!.dateFavori).to.deep.equal(dateResultat.toJSDate())
      const autreSql =
        await OrientationPropositionSqlModel.findByPk(ID_PROPOSITION_1)
      expect(autreSql!.dateFavori).to.be.null()
    })

    it('annule le résultat quand les favoris ne peuvent pas être écrits', async () => {
      // Given
      const exploration = uneExploration()
      await repository.save(exploration)

      // When
      const ecriture = repository.sauvegarderResultat({
        ...exploration,
        resultat: { idsPropositions: ['pas-un-uuid'], date: maintenant }
      })

      // Then
      await expect(ecriture).to.be.rejected()
      const explorationSql =
        await OrientationExplorationSqlModel.findByPk(ID_EXPLORATION)
      expect(explorationSql!.resultat).to.be.null()
      expect(explorationSql!.dateResultat).to.be.null()
    })
  })

  describe('rattacherAuJeune', () => {
    it("rattache au jeune toutes les explorations de l'invité", async () => {
      // Given
      const invite = { profil: unProfilInvite(), idJeune: 'invite-1' }
      await repository.save(uneExploration({ ...invite }))
      await repository.save(
        uneExploration({
          ...invite,
          id: '22222222-2222-4222-8222-222222222222',
          propositions: []
        })
      )

      // When
      await repository.rattacherAuJeune('invite-1', 'jeune-1')

      // Then
      const explorationsSql = await OrientationExplorationSqlModel.findAll()
      expect(explorationsSql.map(({ idJeune }) => idJeune)).to.deep.equal([
        'jeune-1',
        'jeune-1'
      ])
      const retrouvee = await repository.recupererDuJeune(
        ID_EXPLORATION,
        'jeune-1'
      )
      expect(retrouvee).not.to.be.undefined()
    })

    it("n'affecte pas les explorations d'un autre invité", async () => {
      // Given
      await repository.save(
        uneExploration({ idJeune: 'invite-2', profil: unProfilInvite() })
      )

      // When
      await repository.rattacherAuJeune('invite-1', 'jeune-1')

      // Then
      const explorationSql =
        await OrientationExplorationSqlModel.findByPk(ID_EXPLORATION)
      expect(explorationSql!.idJeune).to.be.null()
      expect(explorationSql!.idInvite).to.equal('invite-2')
    })
  })

  describe("à la suppression du jeune ou de l'invité", () => {
    it("garde l'exploration sans le jeune quand le jeune est supprimé", async () => {
      // Given
      await repository.save(uneExploration())

      // When
      await JeuneSqlModel.destroy({ where: { id: 'jeune-1' } })

      // Then
      const explorationSql =
        await OrientationExplorationSqlModel.findByPk(ID_EXPLORATION)
      expect(explorationSql!.idJeune).to.be.null()
      expect(explorationSql!.idInvite).to.be.null()
      expect(await OrientationPropositionSqlModel.count()).to.equal(2)
    })

    it("garde l'exploration sans l'invité quand l'invité est purgé", async () => {
      // Given
      await repository.save(
        uneExploration({ idJeune: 'invite-1', profil: unProfilInvite() })
      )

      // When
      await JeuneInviteSqlModel.destroy({ where: { id: 'invite-1' } })

      // Then
      const explorationSql =
        await OrientationExplorationSqlModel.findByPk(ID_EXPLORATION)
      expect(explorationSql!.idInvite).to.be.null()
      expect(explorationSql!.idJeune).to.be.null()
    })
  })
})
