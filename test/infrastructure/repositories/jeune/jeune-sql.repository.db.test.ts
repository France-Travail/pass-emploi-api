import { DateTime } from 'luxon'
import { before } from 'mocha'
import { JeuneMiloAArchiverSqlModel } from 'src/infrastructure/sequelize/models/jeune-milo-a-archiver.sql-model'
import { RendezVousJeuneAssociationSqlModel } from 'src/infrastructure/sequelize/models/rendez-vous-jeune-association.sql-model'
import { SituationsMiloSqlModel } from 'src/infrastructure/sequelize/models/situations-milo.sql-model'
import {
  TransfertConseillerDto,
  TransfertConseillerSqlModel
} from 'src/infrastructure/sequelize/models/transfert-conseiller.sql-model'
import { DateService } from 'src/utils/date-service'
import { IdService } from 'src/utils/id-service'
import { unConseiller } from 'test/fixtures/conseiller.fixture'
import { uneSituationsMiloDto } from 'test/fixtures/milo.fixture'
import { unEvenementEngagementDto } from 'test/fixtures/sql-models/evenement-engagement.sql-model'
import {
  unFavoriOffreEmploi,
  unFavoriOffreEngagement,
  unFavoriOffreImmersion
} from 'test/fixtures/sql-models/favoris.sql-model'
import { NonTrouveError } from '../../../../src/building-blocks/types/domain-error'
import { failure } from '../../../../src/building-blocks/types/result'
import { Core } from '../../../../src/domain/core'
import { Jeune } from '../../../../src/domain/jeune/jeune'
import { Profil } from '../../../../src/domain/profil'
import { CodeTypeRendezVous } from '../../../../src/domain/rendez-vous/rendez-vous'
import { Recherche } from '../../../../src/domain/offre/recherche/recherche'
import { FirebaseClient } from '../../../../src/infrastructure/clients/firebase-client'
import { JeuneSqlRepository } from '../../../../src/infrastructure/repositories/jeune/jeune-sql.repository.db'
import { TransactionSqlService } from '../../../../src/infrastructure/sequelize/transaction-sql.service.db'
import { RechercheSqlRepository } from '../../../../src/infrastructure/repositories/offre/recherche/recherche-sql.repository.db'
import { ActionSqlModel } from '../../../../src/infrastructure/sequelize/models/action.sql-model'
import { ConseillerSqlModel } from '../../../../src/infrastructure/sequelize/models/conseiller.sql-model'
import { FavoriOffreEmploiSqlModel } from '../../../../src/infrastructure/sequelize/models/favori-offre-emploi.sql-model'
import { FavoriOffreEngagementSqlModel } from '../../../../src/infrastructure/sequelize/models/favori-offre-engagement.sql-model'
import { FavoriOffreImmersionSqlModel } from '../../../../src/infrastructure/sequelize/models/favori-offre-immersion.sql-model'
import {
  JeuneDto,
  JeuneSqlModel
} from '../../../../src/infrastructure/sequelize/models/jeune.sql-model'
import { RechercheSqlModel } from '../../../../src/infrastructure/sequelize/models/recherche.sql-model'
import { RendezVousSqlModel } from '../../../../src/infrastructure/sequelize/models/rendez-vous.sql-model'
import { AsSql } from '../../../../src/infrastructure/sequelize/types'
import { uneDatetime } from '../../../fixtures/date.fixture'
import {
  unConseillerDuJeune,
  unJeune,
  unJeuneSansConseiller,
  uneConfiguration
} from '../../../fixtures/jeune.fixture'
import { uneRecherche } from '../../../fixtures/recherche.fixture'
import { uneActionDto } from '../../../fixtures/sql-models/action.sql-model'
import { unConseillerDto } from '../../../fixtures/sql-models/conseiller.sql-model'
import { unJeuneDto } from '../../../fixtures/sql-models/jeune.sql-model'
import { unRendezVousDto } from '../../../fixtures/sql-models/rendez-vous.sql-model'
import { StubbedClass, expect, stubClass } from '../../../utils'
import {
  DatabaseForTesting,
  getDatabase
} from '../../../utils/database-for-testing'
import { StructureMiloSqlModel } from '../../../../src/infrastructure/sequelize/models/structure-milo.sql-model'
import { PlanActionSqlRepository } from '../../../../src/infrastructure/repositories/plan-action/plan-action-sql.repository.db'
import { PlanActionSqlModel } from '../../../../src/infrastructure/sequelize/models/plan-action.sql-model'
import { PlanActionObjectifSqlModel } from '../../../../src/infrastructure/sequelize/models/plan-action-objectif.sql-model'
import { PlanActionTacheSqlModel } from '../../../../src/infrastructure/sequelize/models/plan-action-tache.sql-model'
import { ReferentielPlanActionSolutionSqlModel } from '../../../../src/infrastructure/sequelize/models/referentiel-plan-action-solution.sql-model'
import { Questionnaire } from '../../../../src/domain/plan-action/questionnaire'
import { uneStructureMiloDto } from '../../../fixtures/sql-models/structureMilo.sql-model'
import { EvenementEngagementHebdoSqlModel } from '../../../../src/infrastructure/sequelize/models/evenement-engagement-hebdo.sql-model'

describe('JeuneSqlRepository', () => {
  const uuid = '9e1a7d9f-4038-4631-9aa1-856ee90c7ff8'
  let databaseForTesting: DatabaseForTesting
  let rechercheSqlRepository: RechercheSqlRepository
  let firebaseClient: StubbedClass<FirebaseClient>
  let jeuneSqlRepository: JeuneSqlRepository
  let idService: StubbedClass<IdService>
  let dateService: StubbedClass<DateService>

  before(() => {
    databaseForTesting = getDatabase()
  })

  beforeEach(async () => {
    await databaseForTesting.cleanPG()
    rechercheSqlRepository = new RechercheSqlRepository(
      databaseForTesting.sequelize
    )
    firebaseClient = stubClass(FirebaseClient)
    idService = stubClass(IdService)
    idService.uuid.returns(uuid)
    dateService = stubClass(DateService)
    dateService.nowJs.returns(uneDatetime().toJSDate())
    jeuneSqlRepository = new JeuneSqlRepository(
      databaseForTesting.sequelize,
      firebaseClient,
      idService,
      dateService
    )
  })

  describe('get', () => {
    let jeune: Jeune

    beforeEach(async () => {
      // Given
      jeune = {
        ...unJeune({
          conseiller: unConseillerDuJeune({ idAgence: undefined })
        }),
        dateSignatureCGU: undefined,
        peutVoirLeComptageDesHeures: undefined
      }
      const conseillerDto = unConseillerDto({
        structure: Core.Structure.POLE_EMPLOI
      })
      await ConseillerSqlModel.creer(conseillerDto)
      await JeuneSqlModel.creer(
        unJeuneDto({
          idConseiller: conseillerDto.id,
          dateCreation: jeune.creationDate.toJSDate(),
          datePremiereConnexion: jeune.datePremiereConnexion!.toJSDate()
        })
      )
    })
    describe('quand le jeune existe', () => {
      it('retourne le jeune', async () => {
        // When
        const result = await jeuneSqlRepository.get('ABCDE')

        // Then
        expect(result).to.deep.equal(jeune)
      })
    })

    describe("quand le jeune n'existe pas", () => {
      it('retourne undefined', async () => {
        // When
        const jeune = await jeuneSqlRepository.get('ZIZOU')

        // Then
        expect(jeune).to.equal(undefined)
      })
    })
  })

  describe('findAll', () => {
    let jeune: Jeune

    beforeEach(async () => {
      // Given
      jeune = {
        ...unJeune({
          conseiller: unConseillerDuJeune({ idAgence: undefined })
        }),
        dateSignatureCGU: undefined,
        peutVoirLeComptageDesHeures: undefined
      }
      const conseillerDto = unConseillerDto({
        structure: Core.Structure.POLE_EMPLOI
      })
      await ConseillerSqlModel.creer(conseillerDto)
      await JeuneSqlModel.creer(
        unJeuneDto({
          idConseiller: conseillerDto.id,
          dateCreation: jeune.creationDate.toJSDate(),
          datePremiereConnexion: jeune.datePremiereConnexion!.toJSDate()
        })
      )
    })
    it('retourne les jeunes', async () => {
      // When
      const result = await jeuneSqlRepository.findAll(['ABCDE'])

      // Then
      expect(result).to.deep.equal([jeune])
    })

    describe("quand le jeune n'existe pas", () => {
      it('retourne undefined', async () => {
        // When
        const jeune = await jeuneSqlRepository.get('ZIZOU')

        // Then
        expect(jeune).to.equal(undefined)
      })
    })
  })

  describe('reinitialiserDatePremiereConnexion', () => {
    it('met datePremiereConnexion à null', async () => {
      // Given
      const conseillerDto = unConseillerDto({
        structure: Core.Structure.POLE_EMPLOI
      })
      await ConseillerSqlModel.creer(conseillerDto)
      const idJeune = 'test-reinitialiser-connexion'
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: idJeune,
          idConseiller: conseillerDto.id,
          datePremiereConnexion: new Date('2021-11-11T08:03:30.000Z')
        })
      )

      // When
      await jeuneSqlRepository.reinitialiserDatePremiereConnexion(idJeune)

      // Then
      const jeuneSql = await JeuneSqlModel.findByPk(idJeune)
      expect(jeuneSql!.datePremiereConnexion).to.be.null()
    })
  })

  describe('recupererIdsAuthentificationDuDispositif', () => {
    async function creerJeune(
      id: string,
      idAuthentification: string | null,
      dispositif: Profil.Dispositif
    ): Promise<void> {
      await JeuneSqlModel.creer(
        unJeuneDto({
          id,
          idConseiller: conseillerDto.id,
          idAuthentification: idAuthentification as string,
          dispositif
        })
      )
    }
    const conseillerDto = unConseillerDto({
      structure: Core.Structure.POLE_EMPLOI
    })

    beforeEach(async () => {
      await ConseillerSqlModel.creer(conseillerDto)
      await creerJeune('j1', 'auth-c', Profil.Dispositif.AIJ)
      await creerJeune('j2', 'auth-a', Profil.Dispositif.AIJ)
      await creerJeune('j3', 'auth-b', Profil.Dispositif.AIJ)
      await creerJeune('j4', 'auth-d', Profil.Dispositif.AVENIR_PRO)
      await creerJeune('j5', null, Profil.Dispositif.AIJ)
    })

    it('renvoie un lot trié du dispositif, sans les jeunes jamais connectés', async () => {
      // When
      const ids =
        await jeuneSqlRepository.recupererIdsAuthentificationDuDispositif(
          Profil.Dispositif.AIJ,
          2
        )

      // Then
      expect(ids).to.deep.equal(['auth-a', 'auth-b'])
    })

    it('reprend après le dernier id du lot précédent', async () => {
      // When
      const ids =
        await jeuneSqlRepository.recupererIdsAuthentificationDuDispositif(
          Profil.Dispositif.AIJ,
          2,
          'auth-b'
        )

      // Then
      expect(ids).to.deep.equal(['auth-c'])
    })
  })

  describe('enregistrerRepriseInvite', () => {
    const idJeune = 'jeune-ex-invite'
    const dateInvite = DateTime.fromISO('2026-05-01T10:00:00.000Z')

    async function creerJeune(dates: {
      datePremiereUtilisationInvite?: Date | null
      dateSignatureCGU?: Date | null
    }): Promise<void> {
      const conseillerDto = unConseillerDto({
        structure: Core.Structure.POLE_EMPLOI
      })
      await ConseillerSqlModel.creer(conseillerDto)
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: idJeune,
          idConseiller: conseillerDto.id,
          datePremiereUtilisationInvite:
            dates.datePremiereUtilisationInvite ?? null,
          dateSignatureCGU: dates.dateSignatureCGU ?? null
        })
      )
    }

    describe('date de première utilisation', () => {
      it("enregistre la date quand le jeune n'en a pas", async () => {
        // Given
        await creerJeune({})

        // When
        await jeuneSqlRepository.enregistrerRepriseInvite(idJeune, {
          datePremiereUtilisation: dateInvite
        })

        // Then
        const jeuneSql = await JeuneSqlModel.findByPk(idJeune)
        expect(jeuneSql!.datePremiereUtilisationInvite).to.deep.equal(
          dateInvite.toJSDate()
        )
      })

      it('conserve la date existante quand elle est plus ancienne', async () => {
        // Given
        await creerJeune({
          datePremiereUtilisationInvite: dateInvite.toJSDate()
        })

        // When
        await jeuneSqlRepository.enregistrerRepriseInvite(idJeune, {
          datePremiereUtilisation: dateInvite.plus({ days: 10 })
        })

        // Then
        const jeuneSql = await JeuneSqlModel.findByPk(idJeune)
        expect(jeuneSql!.datePremiereUtilisationInvite).to.deep.equal(
          dateInvite.toJSDate()
        )
      })

      it('remplace la date existante quand la nouvelle est plus ancienne', async () => {
        // Given
        await creerJeune({
          datePremiereUtilisationInvite: dateInvite.toJSDate()
        })
        const plusAncienne = dateInvite.minus({ days: 10 })

        // When
        await jeuneSqlRepository.enregistrerRepriseInvite(idJeune, {
          datePremiereUtilisation: plusAncienne
        })

        // Then
        const jeuneSql = await JeuneSqlModel.findByPk(idJeune)
        expect(jeuneSql!.datePremiereUtilisationInvite).to.deep.equal(
          plusAncienne.toJSDate()
        )
      })
    })

    describe('date de signature des CGU', () => {
      it("ne modifie pas la date du jeune quand l'invité n'en a pas", async () => {
        // Given
        await creerJeune({ dateSignatureCGU: dateInvite.toJSDate() })

        // When
        await jeuneSqlRepository.enregistrerRepriseInvite(idJeune, {
          datePremiereUtilisation: dateInvite
        })

        // Then
        const jeuneSql = await JeuneSqlModel.findByPk(idJeune)
        expect(jeuneSql!.dateSignatureCGU).to.deep.equal(dateInvite.toJSDate())
      })

      it("reprend la date de l'invité quand le jeune n'en a pas", async () => {
        // Given
        await creerJeune({})

        // When
        await jeuneSqlRepository.enregistrerRepriseInvite(idJeune, {
          datePremiereUtilisation: dateInvite,
          dateSignatureCGU: dateInvite
        })

        // Then
        const jeuneSql = await JeuneSqlModel.findByPk(idJeune)
        expect(jeuneSql!.dateSignatureCGU).to.deep.equal(dateInvite.toJSDate())
      })

      it("reprend la date de l'invité quand elle est plus récente", async () => {
        // Given
        await creerJeune({
          dateSignatureCGU: dateInvite.minus({ days: 10 }).toJSDate()
        })

        // When
        await jeuneSqlRepository.enregistrerRepriseInvite(idJeune, {
          datePremiereUtilisation: dateInvite,
          dateSignatureCGU: dateInvite
        })

        // Then
        const jeuneSql = await JeuneSqlModel.findByPk(idJeune)
        expect(jeuneSql!.dateSignatureCGU).to.deep.equal(dateInvite.toJSDate())
      })

      it('conserve la date du jeune quand elle est plus récente', async () => {
        // Given
        const plusRecente = dateInvite.plus({ days: 10 })
        await creerJeune({ dateSignatureCGU: plusRecente.toJSDate() })

        // When
        await jeuneSqlRepository.enregistrerRepriseInvite(idJeune, {
          datePremiereUtilisation: dateInvite,
          dateSignatureCGU: dateInvite
        })

        // Then
        const jeuneSql = await JeuneSqlModel.findByPk(idJeune)
        expect(jeuneSql!.dateSignatureCGU).to.deep.equal(plusRecente.toJSDate())
      })
    })
  })

  describe('changerDispositifDesJeunesDuConseiller', () => {
    it("rattache au dispositif les jeunes du conseiller, dont ceux qu'il a transférés temporairement, mais pas ceux qu'il suit pour un autre", async () => {
      // Given
      const conseillerDto = unConseillerDto({
        id: 'conseiller-ft',
        structure: Core.Structure.POLE_EMPLOI
      })
      const autreConseillerDto = unConseillerDto({
        id: 'autre-conseiller-ft',
        structure: Core.Structure.POLE_EMPLOI
      })
      await ConseillerSqlModel.bulkCreate([conseillerDto, autreConseillerDto])
      await JeuneSqlModel.bulkCreate([
        unJeuneDto({
          id: 'jeune-1',
          idConseiller: conseillerDto.id,
          structure: Core.Structure.POLE_EMPLOI
        }),
        unJeuneDto({
          id: 'jeune-2',
          idConseiller: conseillerDto.id,
          structure: Core.Structure.POLE_EMPLOI
        }),
        unJeuneDto({
          id: 'jeune-reaffecte-temporairement',
          idConseiller: conseillerDto.id,
          idConseillerInitial: autreConseillerDto.id,
          structure: Core.Structure.POLE_EMPLOI
        }),
        unJeuneDto({
          id: 'jeune-transfere-temporairement',
          idConseiller: autreConseillerDto.id,
          idConseillerInitial: conseillerDto.id,
          structure: Core.Structure.POLE_EMPLOI
        }),
        unJeuneDto({
          id: 'jeune-autre-conseiller',
          idConseiller: autreConseillerDto.id,
          structure: Core.Structure.POLE_EMPLOI
        })
      ])

      // When
      const idsJeunes =
        await jeuneSqlRepository.changerDispositifDesJeunesDuConseiller(
          conseillerDto.id,
          Profil.Dispositif.BRSA
        )

      // Then
      expect(idsJeunes.sort()).to.deep.equal([
        'jeune-1',
        'jeune-2',
        'jeune-transfere-temporairement'
      ])
      const jeunes = await JeuneSqlModel.findAll({ order: [['id', 'ASC']] })
      expect(
        jeunes.map(({ id, dispositif }) => ({ id, dispositif }))
      ).to.deep.equal([
        { id: 'jeune-1', dispositif: Profil.Dispositif.BRSA },
        { id: 'jeune-2', dispositif: Profil.Dispositif.BRSA },
        { id: 'jeune-autre-conseiller', dispositif: Profil.Dispositif.CEJ },
        {
          id: 'jeune-reaffecte-temporairement',
          dispositif: Profil.Dispositif.CEJ
        },
        {
          id: 'jeune-transfere-temporairement',
          dispositif: Profil.Dispositif.BRSA
        }
      ])
    })
  })

  describe('changerDispositifNonAccompagne', () => {
    const dispositifDe = async (
      id: string
    ): Promise<Profil.Dispositif | null> =>
      (await JeuneSqlModel.findByPk(id))!.dispositif

    beforeEach(async () => {
      const conseillerDto = unConseillerDto({
        id: 'conseiller-ft',
        structure: Core.Structure.POLE_EMPLOI
      })
      await ConseillerSqlModel.create(conseillerDto)
      await JeuneSqlModel.bulkCreate([
        unJeuneDto({
          id: 'jeune-espace-candidat',
          idAuthentification: 'sub-espace-candidat',
          idConseiller: undefined,
          structure: Core.Structure.FT_ESPACE_CANDIDAT
        }),
        unJeuneDto({
          id: 'jeune-accompagne',
          idAuthentification: 'sub-accompagne',
          idConseiller: conseillerDto.id,
          structure: Core.Structure.POLE_EMPLOI
        })
      ])
    })

    it("change le dispositif d'un jeune FT non accompagné", async () => {
      // When
      const change = await jeuneSqlRepository.changerDispositifNonAccompagne(
        'sub-espace-candidat',
        Profil.Dispositif.DEMANDEUR_D_EMPLOI
      )

      // Then
      expect(change).to.be.true()
      expect(await dispositifDe('jeune-espace-candidat')).to.equal(
        Profil.Dispositif.DEMANDEUR_D_EMPLOI
      )
    })

    it('ne change rien quand le jeune est déjà dans ce dispositif', async () => {
      // When
      const change = await jeuneSqlRepository.changerDispositifNonAccompagne(
        'sub-espace-candidat',
        Profil.Dispositif.ESPACE_CANDIDAT
      )

      // Then
      expect(change).to.be.false()
      expect(await dispositifDe('jeune-espace-candidat')).to.equal(
        Profil.Dispositif.ESPACE_CANDIDAT
      )
    })

    it('ne touche pas un jeune accompagné', async () => {
      // When
      const change = await jeuneSqlRepository.changerDispositifNonAccompagne(
        'sub-accompagne',
        Profil.Dispositif.DEMANDEUR_D_EMPLOI
      )

      // Then
      expect(change).to.be.false()
      expect(await dispositifDe('jeune-accompagne')).to.equal(
        Profil.Dispositif.CEJ
      )
    })
  })

  describe('save', () => {
    beforeEach(async () => {
      // Given
      const conseillerDto = unConseillerDto({
        structure: Core.Structure.POLE_EMPLOI
      })
      await ConseillerSqlModel.creer(conseillerDto)
    })
    describe("quand c'est un jeune", () => {
      it('crée le jeune', async () => {
        //Given
        const idJeune = 'test-save-jeune'
        // When
        await jeuneSqlRepository.save(unJeune({ id: idJeune }))

        // Then
        const jeune = await JeuneSqlModel.findByPk(idJeune)
        expect(jeune?.id).to.equal(idJeune)
      })
    })

    describe("quand c'est un jeune existant", () => {
      it('met à jour les informations du jeune', async () => {
        //Given
        const idJeune = 'test-save-jeune'
        const idDossier = 'test-id-dossier'
        // When
        await jeuneSqlRepository.save(unJeune({ id: idJeune }))
        await jeuneSqlRepository.save(
          unJeune({
            id: idJeune,
            idPartenaire: idDossier
          })
        )

        // Then
        const jeune = await JeuneSqlModel.findByPk(idJeune)
        expect(jeune?.id).to.equal(idJeune)
        expect(jeune?.idPartenaire).to.equal(idDossier)
      })
    })
  })

  describe('creeSansConseiller', () => {
    it('est enregistré par save et relu par get', async () => {
      // Given
      await jeuneSqlRepository.save(
        unJeune({
          id: 'jeune-venu-seul',
          conseiller: undefined,
          structure: Profil.Structure.FRANCE_TRAVAIL,
          dispositif: Profil.Dispositif.ESPACE_CANDIDAT,
          creeSansConseiller: true
        })
      )

      // When
      const jeune = await jeuneSqlRepository.get('jeune-venu-seul')

      // Then
      expect(jeune?.creeSansConseiller).to.be.true()
    })

    it("n'est pas effacé par un save qui ne le porte pas", async () => {
      // Given
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: 'jeune-venu-seul',
          idConseiller: undefined,
          creeSansConseiller: true
        })
      )
      const jeune = await jeuneSqlRepository.get('jeune-venu-seul')

      // When
      await jeuneSqlRepository.save({
        ...jeune!,
        creeSansConseiller: undefined
      })

      // Then
      const relu = await JeuneSqlModel.findByPk('jeune-venu-seul')
      expect(relu?.creeSansConseiller).to.be.true()
    })
  })

  describe('rendreAutonome', () => {
    it('retire le conseiller, enregistre le profil et les préférences', async () => {
      // Given
      await ConseillerSqlModel.creer(
        unConseillerDto({
          id: 'conseiller-ft',
          structure: Core.Structure.POLE_EMPLOI
        })
      )
      await ConseillerSqlModel.creer(
        unConseillerDto({
          id: 'conseiller-initial',
          structure: Core.Structure.POLE_EMPLOI
        })
      )
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: 'jeune-repris',
          idConseiller: 'conseiller-ft',
          idConseillerInitial: 'conseiller-initial',
          structure: Core.Structure.POLE_EMPLOI,
          dispositif: Profil.Dispositif.CEJ,
          creeSansConseiller: true
        })
      )
      const jeune = await jeuneSqlRepository.get('jeune-repris')

      // When
      await jeuneSqlRepository.rendreAutonome(Jeune.rendreAutonome(jeune!))

      // Then
      const relu = await JeuneSqlModel.findByPk('jeune-repris')
      expect(relu?.idConseiller).to.be.null()
      expect(relu?.idConseillerInitial).to.be.null()
      expect(relu?.structure).to.equal(Profil.Structure.FRANCE_TRAVAIL)
      expect(relu?.dispositif).to.equal(Profil.Dispositif.ESPACE_CANDIDAT)
      expect(relu?.notificationsMessages).to.be.false()
      expect(relu?.notificationsCreationActionConseiller).to.be.false()
      expect(relu?.creeSansConseiller).to.be.true()
      expect(relu?.idAuthentification).to.equal('un-id')
    })
  })

  describe('findAllJeunesByIdsAndConseiller', () => {
    const conseiller = unConseiller({ id: 'test' })
    const conseiller3 = unConseiller({ id: 'test3' })
    const jeune1Id = '1'
    const jeune2Id = '2'
    const jeune3Id = '3'

    beforeEach(async () => {
      // Given
      await ConseillerSqlModel.creer(unConseillerDto({ id: conseiller.id }))
      await ConseillerSqlModel.creer(unConseillerDto({ id: conseiller3.id }))
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: jeune1Id,
          idConseiller: conseiller.id
        })
      )
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: jeune2Id,
          idConseiller: conseiller.id
        })
      )
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: jeune3Id,
          idConseiller: conseiller3.id
        })
      )
    })

    describe('quand les jeunes existent', () => {
      it('retourne la liste des jeunes', async () => {
        // When
        const result = await jeuneSqlRepository.findAllJeunesByIdsAndConseiller(
          [jeune1Id, jeune2Id, jeune3Id],
          conseiller.id
        )

        // Then
        expect(result.length).to.equal(2)
        expect(result[0].id).to.equal(jeune1Id)
        expect(result[1].id).to.equal(jeune2Id)
      })
    })

    describe("quand aucun jeune n'existe", () => {
      it('retourne une liste vide', async () => {
        // When
        const result = await jeuneSqlRepository.findAllJeunesByIdsAndConseiller(
          ['FAUX_ID'],
          conseiller.id
        )

        // Then
        expect(result).to.deep.equal([])
      })
    })
  })

  describe('findAllJeunesByConseillerInitial', () => {
    const conseiller = unConseiller({ id: 'test' })
    const conseiller3 = unConseiller({ id: 'test3' })
    const jeune1Id = '1'
    const jeune2Id = '2'
    const jeune3Id = '3'

    beforeEach(async () => {
      // Given
      await ConseillerSqlModel.creer(unConseillerDto({ id: conseiller.id }))
      await ConseillerSqlModel.creer(unConseillerDto({ id: conseiller3.id }))
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: jeune1Id,
          idConseiller: conseiller3.id,
          idConseillerInitial: conseiller.id
        })
      )
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: jeune2Id,
          idConseiller: conseiller3.id,
          idConseillerInitial: conseiller.id
        })
      )
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: jeune3Id,
          idConseiller: conseiller3.id
        })
      )
    })

    describe('quand les jeunes existent', () => {
      it('retourne la liste des jeunes', async () => {
        // When
        const result =
          await jeuneSqlRepository.findAllJeunesByConseillerInitial(
            conseiller.id
          )

        // Then
        expect(result.length).to.equal(2)
        expect(result[0].id).to.equal(jeune1Id)
        expect(result[1].id).to.equal(jeune2Id)
      })
    })

    describe("quand aucun jeune n'existe", () => {
      it('retourne une liste vide', async () => {
        // When
        const result =
          await jeuneSqlRepository.findAllJeunesByConseillerInitial('FAUX_ID')

        // Then
        expect(result).to.deep.equal([])
      })
    })
  })

  describe('existe', () => {
    let jeune: Jeune

    beforeEach(async () => {
      // Given
      jeune = unJeune()
      const conseillerDto = unConseillerDto({
        structure: Core.Structure.POLE_EMPLOI
      })
      await ConseillerSqlModel.creer(conseillerDto)
      await JeuneSqlModel.creer(
        unJeuneDto({
          idConseiller: conseillerDto.id,
          dateCreation: jeune.creationDate.toJSDate(),
          pushNotificationToken: 'unToken'
        })
      )
    })
    describe('quand le jeune existe', () => {
      it('retourne true', async () => {
        // When
        const result = await jeuneSqlRepository.existe('ABCDE')

        // Then
        expect(result).to.deep.equal(true)
      })
    })

    describe("quand le jeune n'existe pas", () => {
      it('retourne false', async () => {
        // When
        const jeune = await jeuneSqlRepository.existe('ZIZOU')

        // Then
        expect(jeune).to.equal(false)
      })
    })
  })

  describe('getByEmail', () => {
    let jeune: Jeune

    beforeEach(async () => {
      // Given
      jeune = {
        ...unJeuneSansConseiller(),
        dateSignatureCGU: undefined,
        peutVoirLeComptageDesHeures: undefined
      }
      await JeuneSqlModel.creer(
        unJeuneDto({
          idConseiller: undefined,
          dateCreation: jeune.creationDate.toJSDate(),
          datePremiereConnexion: jeune.datePremiereConnexion!.toJSDate()
        })
      )
    })

    describe('quand un jeune existe avec cet email', () => {
      it('retourne le jeune', async () => {
        // When
        const result = await jeuneSqlRepository.getByEmail('john.doe@plop.io')

        // Then
        expect(result).to.deep.equal(jeune)
      })

      it("retourne le jeune quand l'email a une casse différente", async () => {
        // When
        const result = await jeuneSqlRepository.getByEmail('JOHN.DOE@PLOP.IO')

        // Then
        expect(result).to.deep.equal(jeune)
      })

      it("retourne le jeune quand l'email a des espaces en début et fin", async () => {
        // When
        const result = await jeuneSqlRepository.getByEmail(
          '  john.doe@plop.io  '
        )

        // Then
        expect(result).to.deep.equal(jeune)
      })

      it("retourne le jeune quand l'email a une casse différente et des espaces", async () => {
        // When
        const result = await jeuneSqlRepository.getByEmail(
          '  John.Doe@Plop.IO  '
        )

        // Then
        expect(result).to.deep.equal(jeune)
      })
    })

    describe("quand aucun jeune n'existe avec cet email", () => {
      it('retourne undefined', async () => {
        // When
        const jeune = await jeuneSqlRepository.getByEmail('noreply@plop.io')

        // Then
        expect(jeune).to.equal(undefined)
      })
    })

    describe('avec includeConseiller', () => {
      let jeuneAvecConseiller: Jeune

      beforeEach(async () => {
        // Given
        const conseillerDto = unConseillerDto({
          id: 'conseiller-test',
          email: 'conseiller@example.com',
          structure: Core.Structure.MILO
        })
        await ConseillerSqlModel.creer(conseillerDto)

        jeuneAvecConseiller = {
          ...unJeune({
            id: 'jeune-avec-conseiller',
            email: 'jeune.test@example.com',
            conseiller: unConseillerDuJeune({
              id: conseillerDto.id,
              email: conseillerDto.email ?? undefined,
              idAgence: undefined
            }),
            configuration: uneConfiguration({
              idJeune: 'jeune-avec-conseiller'
            })
          }),
          dateSignatureCGU: undefined,
          peutVoirLeComptageDesHeures: undefined
        }

        await JeuneSqlModel.creer(
          unJeuneDto({
            id: 'jeune-avec-conseiller',
            email: 'jeune.test@example.com',
            idConseiller: conseillerDto.id,
            dateCreation: jeuneAvecConseiller.creationDate.toJSDate(),
            datePremiereConnexion:
              jeuneAvecConseiller.datePremiereConnexion!.toJSDate()
          })
        )
      })

      it('retourne le jeune avec son conseiller', async () => {
        // When
        const result = await jeuneSqlRepository.getByEmail(
          'jeune.test@example.com',
          { includeConseiller: true }
        )

        // Then
        expect(result).to.deep.equal(jeuneAvecConseiller)
      })

      it("retourne le jeune avec son conseiller quand l'email a une casse différente", async () => {
        // When
        const result = await jeuneSqlRepository.getByEmail(
          'JEUNE.TEST@EXAMPLE.COM',
          { includeConseiller: true }
        )

        // Then
        expect(result).to.deep.equal(jeuneAvecConseiller)
      })

      it("retourne le jeune avec son conseiller quand l'email a des espaces", async () => {
        // When
        const result = await jeuneSqlRepository.getByEmail(
          '  jeune.test@example.com  ',
          { includeConseiller: true }
        )

        // Then
        expect(result).to.deep.equal(jeuneAvecConseiller)
      })

      it("retourne undefined quand aucun jeune n'existe avec cet email", async () => {
        // When
        const result = await jeuneSqlRepository.getByEmail(
          'inexistant@example.com',
          { includeConseiller: true }
        )

        // Then
        expect(result).to.equal(undefined)
      })
    })
  })

  describe('supprimer', () => {
    it('supprime le jeune', async () => {
      // Given
      const conseillerDto = unConseillerDto({
        structure: Core.Structure.POLE_EMPLOI
      })
      await ConseillerSqlModel.creer(conseillerDto)
      await JeuneSqlModel.creer(unJeuneDto({ idConseiller: conseillerDto.id }))

      // When
      expect(await jeuneSqlRepository.get('ABCDE')).not.to.be.undefined()
      await jeuneSqlRepository.supprimer('ABCDE')

      // Then
      expect(await jeuneSqlRepository.get('ABCDE')).to.be.undefined()
    })

    describe('supprime toutes les dépendences au jeune', () => {
      // Given - When
      const conseillerDto = unConseillerDto({
        structure: Core.Structure.POLE_EMPLOI
      })
      const jeuneDto = unJeuneDto({ idConseiller: conseillerDto.id })
      const actionDto = uneActionDto({ idJeune: jeuneDto.id })
      const rechercheEmploi = uneRecherche({
        idJeune: jeuneDto.id,
        type: Recherche.Type.OFFRES_EMPLOI,
        criteres: {}
      })
      const rendezVousDto = unRendezVousDto()
      const favoriOffreEmploi = unFavoriOffreEmploi({ idJeune: jeuneDto.id })
      const favoriOffreEngagement = unFavoriOffreEngagement({
        idJeune: jeuneDto.id
      })
      const favoriOffreImmersion = unFavoriOffreImmersion({
        idJeune: jeuneDto.id
      })
      const unTransfertDto: AsSql<TransfertConseillerDto> = {
        id: '070fa845-7316-496e-b96c-b69c2a1f4ce8',
        dateTransfert: new Date('2022-04-02T03:24:00'),
        idJeune: jeuneDto.id,
        idConseillerCible: conseillerDto.id,
        idConseillerSource: conseillerDto.id,
        idConseillerQuiTransfert: null,
        typeTransfert: null,
        emailJeune: null
      }
      const evenementEngagement = unEvenementEngagementDto({
        idUtilisateur: jeuneDto.id
      })
      const situations = uneSituationsMiloDto({ idJeune: jeuneDto.id })

      beforeEach(async () => {
        await ConseillerSqlModel.creer(conseillerDto)
        await JeuneSqlModel.creer(jeuneDto)
        await ActionSqlModel.creer(actionDto)
        await rechercheSqlRepository.save(rechercheEmploi)
        await RendezVousSqlModel.create(rendezVousDto)
        await RendezVousJeuneAssociationSqlModel.create({
          idRendezVous: rendezVousDto.id,
          idJeune: jeuneDto.id
        })
        await FavoriOffreEmploiSqlModel.create(favoriOffreEmploi)
        await FavoriOffreEngagementSqlModel.create(favoriOffreEngagement)
        await FavoriOffreImmersionSqlModel.create(favoriOffreImmersion)
        await TransfertConseillerSqlModel.create(unTransfertDto)
        await EvenementEngagementHebdoSqlModel.create(evenementEngagement)
        await SituationsMiloSqlModel.create(situations)
        // await JeuneMiloAArchiverSqlModel.create({ idJeune: jeuneDto.id })

        await jeuneSqlRepository.supprimer(jeuneDto.id)
      })

      it('supprime le jeune', async () => {
        expect(await jeuneSqlRepository.get(jeuneDto.id)).to.be.undefined()
      })
      it('supprime les actions du jeune', async () => {
        expect(await ActionSqlModel.findByPk(actionDto.id)).to.be.null()
      })
      it('supprime les recherches du jeune', async () => {
        expect(
          await RechercheSqlModel.findByPk(rechercheEmploi.id)
        ).to.be.null()
      })
      it('supprime les transferts du jeune', async () => {
        expect(
          await TransfertConseillerSqlModel.findByPk(unTransfertDto.id)
        ).to.be.null()
      })
      it('supprime les favoris emploi du jeune', async () => {
        expect(
          await FavoriOffreEmploiSqlModel.findByPk(favoriOffreEmploi.id)
        ).to.be.null()
      })
      it('supprime les favoris engagement du jeune', async () => {
        expect(
          await FavoriOffreEngagementSqlModel.findByPk(favoriOffreEngagement.id)
        ).to.be.null()
      })
      it('supprime les favoris immersion du jeune', async () => {
        expect(
          await FavoriOffreImmersionSqlModel.findByPk(favoriOffreImmersion.id)
        ).to.be.null()
      })
      it('ne supprime pas le conseiller du jeune', async () => {
        expect(
          await ConseillerSqlModel.findByPk(conseillerDto.id)
        ).not.to.be.null()
      })
      it("supprime l'association rendez-vous jeune", async () => {
        expect(
          await RendezVousJeuneAssociationSqlModel.findAll({
            where: { idJeune: jeuneDto.id }
          })
        ).to.deep.equal([])
      })
      it('supprime le rendez-vous devenu orphelin (plus aucun jeune associé)', async () => {
        expect(await RendezVousSqlModel.findByPk(rendezVousDto.id)).to.be.null()
      })
      it("ne supprime pas les evenements d'engagement du jeune", async () => {
        expect(
          await EvenementEngagementHebdoSqlModel.findAll({
            where: { idUtilisateur: jeuneDto.id }
          })
        ).not.to.be.null()
      })
      it('supprime les situations du jeune', async () => {
        expect(
          await SituationsMiloSqlModel.findAll({
            where: { idJeune: jeuneDto.id }
          })
        ).to.deep.equal([])
      })
      it('supprime le marquage du jeune à archiver', async () => {
        await expect(
          await JeuneMiloAArchiverSqlModel.findAll({
            where: { idJeune: jeuneDto.id }
          })
        ).to.deep.equal([])
      })
    })

    describe('quand le rendez-vous orphelin est un atelier collectif', () => {
      it('ne supprime pas ce rendez-vous', async () => {
        // Given
        const conseillerDto = unConseillerDto({
          structure: Core.Structure.MILO
        })
        await ConseillerSqlModel.creer(conseillerDto)
        const jeuneDto = unJeuneDto({
          id: 'JEUNE-ATELIER',
          idConseiller: conseillerDto.id
        })
        await JeuneSqlModel.creer(jeuneDto)
        const atelierDto = unRendezVousDto({
          type: CodeTypeRendezVous.ATELIER
        })
        await RendezVousSqlModel.create(atelierDto)
        await RendezVousJeuneAssociationSqlModel.create({
          idRendezVous: atelierDto.id,
          idJeune: jeuneDto.id
        })

        // When
        await jeuneSqlRepository.supprimer(jeuneDto.id)

        // Then
        expect(
          await RendezVousSqlModel.findByPk(atelierDto.id)
        ).not.to.be.null()
      })
    })

    describe('quand un rendez-vous est encore associé à un autre jeune', () => {
      it('ne supprime pas ce rendez-vous', async () => {
        // Given
        const conseillerDto = unConseillerDto({
          structure: Core.Structure.MILO
        })
        await ConseillerSqlModel.creer(conseillerDto)
        const jeuneASupprimerDto = unJeuneDto({
          id: 'JEUNE-A-SUPPRIMER',
          idConseiller: conseillerDto.id
        })
        const autreJeuneDto = unJeuneDto({
          id: 'AUTRE-JEUNE',
          idConseiller: conseillerDto.id,
          idAuthentification: 'un-autre-id',
          email: 'autre@plop.io'
        })
        await JeuneSqlModel.creer(jeuneASupprimerDto)
        await JeuneSqlModel.creer(autreJeuneDto)
        const rendezVousDto = unRendezVousDto()
        await RendezVousSqlModel.create(rendezVousDto)
        await RendezVousJeuneAssociationSqlModel.create({
          idRendezVous: rendezVousDto.id,
          idJeune: jeuneASupprimerDto.id
        })
        await RendezVousJeuneAssociationSqlModel.create({
          idRendezVous: rendezVousDto.id,
          idJeune: autreJeuneDto.id
        })

        // When
        await jeuneSqlRepository.supprimer(jeuneASupprimerDto.id)

        // Then
        expect(
          await RendezVousSqlModel.findByPk(rendezVousDto.id)
        ).not.to.be.null()
        expect(
          await RendezVousJeuneAssociationSqlModel.findAll({
            where: { idRendezVous: rendezVousDto.id }
          })
        ).to.have.lengthOf(1)
      })
    })
  })

  describe('supprimerEnMasse', () => {
    const conseillerDto = unConseillerDto()
    const premierJeuneDto = unJeuneDto({
      id: 'premier-jeune',
      email: 'premier@jeune.fr',
      idConseiller: conseillerDto.id
    })
    const secondJeuneDto = unJeuneDto({
      id: 'second-jeune',
      email: 'second@jeune.fr',
      idConseiller: conseillerDto.id
    })
    const jeuneConserveDto = unJeuneDto({
      id: 'jeune-conserve',
      email: 'conserve@jeune.fr',
      idConseiller: conseillerDto.id
    })
    const rdvDesJeunesSupprimes = unRendezVousDto({
      id: 'b1797fa0-804f-11ec-a8a3-0242ac120002'
    })
    const rdvAvecUnJeuneConserve = unRendezVousDto({
      id: 'c28a8fa0-804f-11ec-a8a3-0242ac120002'
    })

    beforeEach(async () => {
      await ConseillerSqlModel.creer(conseillerDto)
      await JeuneSqlModel.bulkCreate([
        premierJeuneDto,
        secondJeuneDto,
        jeuneConserveDto
      ])
      await RendezVousSqlModel.bulkCreate([
        rdvDesJeunesSupprimes,
        rdvAvecUnJeuneConserve
      ])
      await RendezVousJeuneAssociationSqlModel.bulkCreate([
        { idRendezVous: rdvDesJeunesSupprimes.id, idJeune: premierJeuneDto.id },
        { idRendezVous: rdvDesJeunesSupprimes.id, idJeune: secondJeuneDto.id },
        {
          idRendezVous: rdvAvecUnJeuneConserve.id,
          idJeune: premierJeuneDto.id
        },
        {
          idRendezVous: rdvAvecUnJeuneConserve.id,
          idJeune: jeuneConserveDto.id
        }
      ])
    })

    it('supprime les jeunes et leurs seuls rendez-vous devenus orphelins', async () => {
      // When
      const idsSupprimes = await jeuneSqlRepository.supprimerEnMasse([
        premierJeuneDto.id,
        secondJeuneDto.id,
        'deja-supprime'
      ])

      // Then
      expect(idsSupprimes).to.have.members([
        premierJeuneDto.id,
        secondJeuneDto.id
      ])
      expect(
        (await JeuneSqlModel.findAll()).map(jeune => jeune.id)
      ).to.deep.equal([jeuneConserveDto.id])
      expect(
        await RendezVousSqlModel.findByPk(rdvDesJeunesSupprimes.id)
      ).to.be.null()
      expect(
        await RendezVousSqlModel.findByPk(rdvAvecUnJeuneConserve.id)
      ).not.to.be.null()
    })

    it("supprime le plan d'action des jeunes avec ses objectifs et ses tâches", async () => {
      // Given
      await ReferentielPlanActionSolutionSqlModel.create({
        id: 'p-2',
        type: 'LIEN',
        libelle: 'Je consulte des sites',
        situations: [],
        authentifications: [],
        territoires: [],
        active: true,
        dateMaj: uneDatetime().toJSDate()
      })
      await new PlanActionSqlRepository().save({
        id: '11111111-1111-4111-8111-111111111111',
        idJeune: premierJeuneDto.id,
        dateCreation: uneDatetime(),
        objectifs: [
          {
            id: 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa',
            titre: 'Trouver une alternance',
            theme: Questionnaire.Besoin.ALTERNANCE,
            taches: [
              {
                id: 'bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb',
                idSolution: 'p-2',
                terminee: false,
                dateCreation: uneDatetime()
              }
            ]
          }
        ]
      })

      // When
      const idsSupprimes = await jeuneSqlRepository.supprimerEnMasse([
        premierJeuneDto.id
      ])

      // Then
      expect(idsSupprimes).to.deep.equal([premierJeuneDto.id])
      expect(await PlanActionSqlModel.count()).to.equal(0)
      expect(await PlanActionObjectifSqlModel.count()).to.equal(0)
      expect(await PlanActionTacheSqlModel.count()).to.equal(0)
    })

    it("s'annule avec la transaction de l'appelant", async () => {
      // Given
      const transactionService = new TransactionSqlService(
        databaseForTesting.sequelize
      )

      // When
      await transactionService.executer(async () => {
        await jeuneSqlRepository.supprimerEnMasse([premierJeuneDto.id])
        return failure(new NonTrouveError('Archive', premierJeuneDto.id))
      })

      // Then
      expect(await JeuneSqlModel.findByPk(premierJeuneDto.id)).not.to.be.null()
    })
  })

  describe('transferAndSaveAll', () => {
    let jeuneATransfererDto: AsSql<JeuneDto>
    beforeEach(async () => {
      await ConseillerSqlModel.creer(
        unConseillerDto({ id: 'idConseillerCible' })
      )
      await ConseillerSqlModel.creer(
        unConseillerDto({ id: 'idConseillerSource' })
      )
      await StructureMiloSqlModel.create(uneStructureMiloDto({ id: 'test' }))
      jeuneATransfererDto = unJeuneDto({
        id: 'unJeuneATransferer',
        idConseiller: 'idConseillerSource',
        idStructureMilo: 'test'
      })
      await JeuneSqlModel.creer(jeuneATransfererDto)
    })

    describe("quand le jeune n'était pas en transfert temporaire", () => {
      describe('quand le jeune est transféré de manière définitive', () => {
        it('transfère les chats, crée des transferts, met à jour le jeune avec son conseiller', async () => {
          // Given
          const jeuneATransferer: Jeune = {
            ...unJeune({
              id: 'unJeuneATransferer',
              datePremiereConnexion: DateTime.fromJSDate(
                jeuneATransfererDto.datePremiereConnexion!
              ),
              conseiller: unConseillerDuJeune({
                id: 'idConseillerCible',
                idAgence: undefined
              }),
              configuration: uneConfiguration({ idJeune: 'unJeuneATransferer' })
            }),
            dateSignatureCGU: undefined,
            peutVoirLeComptageDesHeures: undefined
          }

          // When
          await jeuneSqlRepository.transferAndSaveAll(
            [jeuneATransferer],
            'idConseillerCible',
            'idConseillerSource',
            'idConseillerSource',
            Jeune.TypeTransfert.DEFINITIF
          )

          // Then
          expect(firebaseClient.transfererChat).to.have.been.calledWithExactly(
            'idConseillerCible',
            ['unJeuneATransferer']
          )

          const jeune = await jeuneSqlRepository.get('unJeuneATransferer')
          expect(jeune).to.be.deep.equal(jeuneATransferer)
          const jeuneSql = await JeuneSqlModel.findByPk('unJeuneATransferer')
          expect(jeuneSql?.idStructureMilo).to.equal('test')
          expect(jeune?.conseillerInitial).to.be.undefined()

          const transfertsSql = await TransfertConseillerSqlModel.findAll()
          expect(transfertsSql).to.have.length(1)
          expect(transfertsSql[0].idConseillerSource).to.equal(
            'idConseillerSource'
          )
          expect(transfertsSql[0].idConseillerCible).to.equal(
            'idConseillerCible'
          )
          expect(transfertsSql[0].id).to.equal(uuid)
          expect(transfertsSql[0].emailJeune).to.equal(jeuneATransferer.email)
          expect(transfertsSql[0].idConseillerQuiTransfert).to.equal(
            'idConseillerSource'
          )
          expect(transfertsSql[0].typeTransfert).to.equal(
            Jeune.TypeTransfert.DEFINITIF
          )
          expect(transfertsSql[0].dateTransfert).to.deep.equal(
            uneDatetime().toJSDate()
          )
        })
      })
      describe('quand le jeune est transféré de manière temporaire', () => {
        it('met à jour le jeune avec son conseiller et son conseiller initial', async () => {
          // Given
          const jeuneATransferer: Jeune = unJeune({
            id: 'unJeuneATransferer',
            datePremiereConnexion: DateTime.fromJSDate(
              jeuneATransfererDto.datePremiereConnexion!
            ),
            conseiller: unConseillerDuJeune({ id: 'idConseillerCible' }),
            conseillerInitial: {
              id: 'idConseillerSource'
            }
          })

          // When
          await jeuneSqlRepository.transferAndSaveAll(
            [jeuneATransferer],
            'idConseillerCible',
            'idConseillerSource',
            'idConseillerSource',
            Jeune.TypeTransfert.TEMPORAIRE
          )

          // Then
          const jeune = await jeuneSqlRepository.get('unJeuneATransferer')
          expect(jeune?.conseillerInitial).to.be.deep.equal({
            id: 'idConseillerSource'
          })
        })
      })
    })

    describe('quand le jeune était en transfert temporaire', () => {
      describe('quand le jeune est transféré de manière définitive', () => {
        it('met le conseiller initial à null', async () => {
          // Given
          const jeuneEnTransfertDto = unJeuneDto({
            id: 'jeune-en-transfert',
            idConseiller: 'idConseillerSource',
            idConseillerInitial: 'idConseillerCible'
          })
          await JeuneSqlModel.creer(jeuneEnTransfertDto)
          const jeuneATransferer: Jeune = {
            ...unJeune({
              id: 'jeune-en-transfert',
              datePremiereConnexion: DateTime.fromJSDate(
                jeuneEnTransfertDto.datePremiereConnexion!
              ),
              conseiller: unConseillerDuJeune({
                id: 'idConseillerCible',
                idAgence: undefined
              }),
              configuration: uneConfiguration({ idJeune: 'jeune-en-transfert' })
            }),
            dateSignatureCGU: undefined,
            peutVoirLeComptageDesHeures: undefined
          }

          // When
          await jeuneSqlRepository.transferAndSaveAll(
            [jeuneATransferer],
            'idConseillerCible',
            'idConseillerSource',
            'idConseillerSource',
            Jeune.TypeTransfert.DEFINITIF
          )

          // Then
          const jeune = await jeuneSqlRepository.get('jeune-en-transfert')
          expect(jeune).to.be.deep.equal(jeuneATransferer)
          expect(jeune?.conseillerInitial).to.be.undefined()
        })
      })
    })
  })
})
