import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { Op } from 'sequelize'
import { SinonSandbox } from 'sinon'
import { SuiviJob } from 'src/domain/suivi-job'
import { RendezVousJeuneAssociationSqlModel } from 'src/infrastructure/sequelize/models/rendez-vous-jeune-association.sql-model'
import { uneDatetime } from 'test/fixtures/date.fixture'
import { NettoyerLesDonneesJobHandler } from '../../../src/application/jobs/nettoyer-les-donnees.job.handler.db'
import { Planificateur } from '../../../src/domain/planificateur'
import {
  CodeTypeRendezVous,
  RendezVous,
  TYPES_ANIMATIONS_COLLECTIVES
} from '../../../src/domain/rendez-vous/rendez-vous'
import { ActionSqlModel } from '../../../src/infrastructure/sequelize/models/action.sql-model'
import { ArchiveJeuneSqlModel } from '../../../src/infrastructure/sequelize/models/archive-jeune.sql-model'
import { JeuneInviteSqlModel } from '../../../src/infrastructure/sequelize/models/jeune-invite.sql-model'
import { JeuneSqlModel } from '../../../src/infrastructure/sequelize/models/jeune.sql-model'
import { CacheApiPartenaireSqlModel } from '../../../src/infrastructure/sequelize/models/cache-api-partenaire.sql-model'
import {
  RendezVousDto,
  RendezVousSqlModel
} from '../../../src/infrastructure/sequelize/models/rendez-vous.sql-model'
import { SuiviJobSqlModel } from '../../../src/infrastructure/sequelize/models/suivi-job.sql-model'
import { AsSql } from '../../../src/infrastructure/sequelize/types'
import { DateService } from '../../../src/utils/date-service'
import { uneActionDto } from '../../fixtures/sql-models/action.sql-model'
import { unJeuneInviteDto } from '../../fixtures/sql-models/jeune-invite.sql-model'
import { unJeuneDto } from '../../fixtures/sql-models/jeune.sql-model'
import { unRendezVousDto } from '../../fixtures/sql-models/rendez-vous.sql-model'
import { createSandbox, expect, StubbedClass, stubClass } from '../../utils'
import { getDatabase } from '../../utils/database-for-testing'
import Source = RendezVous.Source
import { Chat } from '../../../src/domain/chat'
import { Authentification } from '../../../src/domain/authentification'
import { ConseillerSqlModel } from '../../../src/infrastructure/sequelize/models/conseiller.sql-model'
import { unConseillerDto } from '../../fixtures/sql-models/conseiller.sql-model'
import { FavoriOffreEmploiSqlModel } from '../../../src/infrastructure/sequelize/models/favori-offre-emploi.sql-model'
import { FavoriOffreEngagementSqlModel } from '../../../src/infrastructure/sequelize/models/favori-offre-engagement.sql-model'
import { FavoriOffreImmersionSqlModel } from '../../../src/infrastructure/sequelize/models/favori-offre-immersion.sql-model'
import {
  unFavoriOffreEmploi,
  unFavoriOffreEngagement,
  unFavoriOffreImmersion
} from '../../fixtures/sql-models/favoris.sql-model'
import { NotificationJeuneSqlModel } from '../../../src/infrastructure/sequelize/models/notification-jeune.sql-model'
import { RechercheSqlModel } from '../../../src/infrastructure/sequelize/models/recherche.sql-model'
import { uneRechercheDto } from '../../fixtures/sql-models/recherche.sql-model'
import { LogModificationRendezVousSqlModel } from '../../../src/infrastructure/sequelize/models/log-modification-rendez-vous-sql.model'
import { ComptageJeuneSqlModel } from '../../../src/infrastructure/sequelize/models/comptage-jeune.sql-model'
import { ActualiteMiloSqlModel } from '../../../src/infrastructure/sequelize/models/actualite-milo.sql-model'
import { StructureMiloSqlModel } from '../../../src/infrastructure/sequelize/models/structure-milo.sql-model'
import { Communication } from '../../../src/domain/communication'
import { CommunicationEnvoi } from '../../../src/domain/communication-envoi'
import { CommunicationEnvoiSqlModel } from '../../../src/infrastructure/sequelize/models/communication-envoi.sql-model'
import { CommunicationSqlModel } from '../../../src/infrastructure/sequelize/models/communication.sql-model'
import { PopulationSqlModel } from '../../../src/infrastructure/sequelize/models/population.sql-model'
import { OrientationExplorationSqlModel } from '../../../src/infrastructure/sequelize/models/orientation-exploration.sql-model'
import { OrientationPropositionSqlModel } from '../../../src/infrastructure/sequelize/models/orientation-proposition.sql-model'
import { ReferentielRomeFicheMetierSqlModel } from '../../../src/infrastructure/sequelize/models/referentiel-rome-fiche-metier.sql-model'
import { uneFicheMetierRomeDto } from '../../fixtures/sql-models/referentiel-rome.sql-model'

let stats: SuiviJob

const idJeuneAUpdateSonConseillerInitial = 'push1'
const idJeune2 = 'push2'
const idJeune3 = 'push3'
const idJeuneJamaisConnecteRecent = 'jamais-connecte-recent'
const idExplorationASupprimer = '11111111-1111-4111-8111-111111111111'
const idExplorationAGarder = '22222222-2222-4222-8222-222222222222'
const idPropositionASupprimer = 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'
const idPropositionAGarder = 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb'
const maintenant = uneDatetime()

describe('NettoyerLesDonneesJobHandler', () => {
  let nettoyerLesDonneesJobHandler: NettoyerLesDonneesJobHandler
  let dateService: StubbedClass<DateService>
  let suiviJobService: StubbedType<SuiviJob.Service>
  let rendezVousDto: AsSql<RendezVousDto>
  let rendezVousDtoAGarder: AsSql<RendezVousDto>
  let rendezVousDtoMiloASupprimer: AsSql<RendezVousDto>
  let rendezVousDtoAvecUneDateRecente: AsSql<RendezVousDto>
  let rendezVousMiloAvantNettoyage: RendezVousSqlModel | null
  let rendezVousAvantNettoyage: RendezVousSqlModel | null
  let animationsCollectivesFutureSansInscrit: AsSql<RendezVousDto>
  let animationsCollectivesPasseesAvecInscrits: AsSql<RendezVousDto>
  let authentificationRepository: StubbedType<Authentification.Repository>
  let chatRepository: StubbedType<Chat.Repository>

  before(async () => {
    const databaseForTesting = getDatabase()
    await databaseForTesting.cleanPG()

    const sandbox: SinonSandbox = createSandbox()
    dateService = stubClass(DateService)
    dateService = stubClass(DateService)
    dateService.now.returns(maintenant)
    suiviJobService = stubInterface(sandbox)
    authentificationRepository = stubInterface(sandbox)
    chatRepository = stubInterface(sandbox)

    nettoyerLesDonneesJobHandler = new NettoyerLesDonneesJobHandler(
      dateService,
      suiviJobService,
      databaseForTesting.sequelize,
      authentificationRepository,
      chatRepository
    )

    // Given - Conseillers
    await ConseillerSqlModel.bulkCreate([
      unConseillerDto({
        id: 'con1',
        dateDerniereConnexion: maintenant.minus({ years: 2, day: 2 }).toJSDate()
      }),
      unConseillerDto({
        id: 'con2',
        dateDerniereConnexion: maintenant.minus({ days: 10 }).toJSDate()
      })
    ])
    // Given - Jeunes
    await JeuneSqlModel.bulkCreate([
      unJeuneDto({
        id: 'idJeuneASupprimer',
        idConseiller: 'con1',
        dateDerniereConnexion: maintenant.minus({ years: 2, day: 2 }).toJSDate()
      }),
      unJeuneDto({
        id: 'idJeuneASupprimerConseillerEstInactif',
        dateDerniereConnexion: maintenant.minus({ days: 10 }).toJSDate(),
        idConseiller: 'con1'
      }),
      unJeuneDto({
        id: idJeuneAUpdateSonConseillerInitial,
        dateDerniereConnexion: maintenant.minus({ days: 10 }).toJSDate(),
        idConseiller: 'con2',
        idConseillerInitial: 'con1'
      }),
      unJeuneDto({
        id: idJeune2,
        dateDerniereConnexion: maintenant.minus({ days: 59 }).toJSDate(),
        dateDerniereActivite: maintenant.minus({ days: 59 }).toJSDate(),
        idConseiller: undefined
      }),
      unJeuneDto({
        id: idJeune3,
        dateDerniereConnexion: maintenant.minus({ days: 62 }).toJSDate(),
        dateDerniereActivite: maintenant.minus({ days: 62 }).toJSDate(),
        idConseiller: undefined
      }),
      unJeuneDto({
        id: 'idJeuneJamaisConnecteAncien',
        dateCreation: maintenant.minus({ years: 2, days: 2 }).toJSDate(),
        dateDerniereConnexion: null,
        idConseiller: undefined
      }),
      unJeuneDto({
        id: idJeuneJamaisConnecteRecent,
        dateCreation: maintenant.minus({ days: 10 }).toJSDate(),
        dateDerniereConnexion: null,
        idConseiller: undefined
      })
    ])
    // Given - Invités
    await JeuneInviteSqlModel.bulkCreate([
      unJeuneInviteDto({
        id: 'invite-actif',
        idAuthentification: 'sub-invite-actif',
        pushNotificationToken: 'token',
        dateDerniereActivite: maintenant.minus({ days: 59 }).toJSDate()
      }),
      unJeuneInviteDto({
        id: 'invite-inactif',
        idAuthentification: 'sub-invite-inactif',
        pushNotificationToken: 'token',
        dateDerniereActivite: maintenant.minus({ days: 62 }).toJSDate()
      })
    ])
    // Given - Archive
    await ArchiveJeuneSqlModel.create({
      idJeune: 'idJeuneAArchiver',
      prenom: 'prenom',
      nom: 'nom',
      motif: 'motif',
      dateArchivage: maintenant.minus({ years: 2, day: 1 }).toJSDate(),
      donnees: { nom: 'nom' }
    })
    await ArchiveJeuneSqlModel.create({
      idJeune: 'idJeuneAGarder',
      prenom: 'prenom',
      nom: 'nom',
      motif: 'motif',
      dateArchivage: maintenant.minus({ years: 2 }).plus({ day: 1 }).toJSDate(),
      donnees: { nom: 'nom' }
    })

    // Given - Log Api Partenaire
    await CacheApiPartenaireSqlModel.create({
      id: 'a282ae5e-b1f0-4a03-86a3-1870d913da93',
      date: maintenant.minus({ week: 2, day: 1 }).toJSDate(),
      idUtilisateur: 'idUtilisateur',
      typeUtilisateur: 'typeUtilisateur',
      pathPartenaire: 'pathASupprimer',
      resultatPartenaire: { nom: 'nom' },
      resultat: { nom: 'nom' },
      transactionId: 'transactionId'
    })
    await CacheApiPartenaireSqlModel.create({
      id: '826553e8-7581-44ab-9d76-f04be13f8971',
      date: maintenant.minus({ week: 2 }).plus({ day: 1 }).toJSDate(),
      idUtilisateur: 'idUtilisateur',
      typeUtilisateur: 'typeUtilisateur',
      pathPartenaire: 'pathAGarder',
      resultatPartenaire: { nom: 'nom' },
      resultat: { nom: 'nom' },
      transactionId: 'transactionId'
    })

    // Given - Suivi Job
    await SuiviJobSqlModel.create({
      id: 1,
      dateExecution: maintenant.minus({ days: 3 }).toJSDate(),
      jobType: Planificateur.JobType.NETTOYER_LES_DONNEES,
      succes: false,
      resultat: {},
      nbErreurs: 10,
      tempsExecution: 10
    })
    await SuiviJobSqlModel.create({
      id: 2,
      dateExecution: maintenant.minus({ days: 1 }).toJSDate(),
      jobType: Planificateur.JobType.NETTOYER_LES_DONNEES,
      succes: false,
      resultat: {},
      nbErreurs: 10,
      tempsExecution: 10
    })
    await NotificationJeuneSqlModel.create({
      id: 'notifAGarder',
      idJeune: idJeune2,
      dateNotif: maintenant.minus({ days: 1 }).toJSDate(),
      type: 'TEST',
      titre: 'test',
      description: 'test',
      idObjet: null
    })
    await NotificationJeuneSqlModel.create({
      id: 'notifASupprimer',
      idJeune: idJeune2,
      dateNotif: maintenant.minus({ days: 10 }).toJSDate(),
      type: 'TEST',
      titre: 'test',
      description: 'test',
      idObjet: null
    })

    // Given - Rendez-vous
    rendezVousDto = unRendezVousDto({
      date: maintenant.minus({ years: 2 }).toJSDate()
    })
    rendezVousDtoAGarder = unRendezVousDto({
      date: maintenant.minus({ years: 2 }).plus({ days: 1 }).toJSDate()
    })
    await RendezVousSqlModel.create(rendezVousDto)
    await RendezVousSqlModel.create(rendezVousDtoAGarder)
    rendezVousAvantNettoyage = await RendezVousSqlModel.findByPk(
      rendezVousDto.id
    )
    // Given - Rendez-vous Milo
    rendezVousDtoMiloASupprimer = unRendezVousDto({
      date: maintenant.minus({ months: 7 }).toJSDate(),
      source: Source.MILO
    })
    rendezVousDtoAvecUneDateRecente = unRendezVousDto({
      date: maintenant.minus({ months: 1 }).toJSDate(),
      source: Source.MILO
    })
    await RendezVousSqlModel.create(rendezVousDtoMiloASupprimer)
    await RendezVousSqlModel.create(rendezVousDtoAvecUneDateRecente)
    rendezVousMiloAvantNettoyage = await RendezVousSqlModel.findByPk(
      rendezVousDtoMiloASupprimer.id
    )

    // Given - Actions
    await ActionSqlModel.bulkCreate([
      uneActionDto({
        idJeune: idJeuneAUpdateSonConseillerInitial,
        dateEcheance: maintenant.minus({ years: 2, days: 1 }).toJSDate()
      }),
      uneActionDto({
        idJeune: idJeuneAUpdateSonConseillerInitial,
        dateEcheance: maintenant
          .minus({ years: 2 })
          .plus({ days: 1 })
          .toJSDate()
      })
    ])

    // Given - Animations collectives
    const animationsCollectivesPasseesSansInscrit = unRendezVousDto({
      date: maintenant.minus({ day: 1 }).toJSDate(),
      type: CodeTypeRendezVous.INFORMATION_COLLECTIVE
    })
    animationsCollectivesFutureSansInscrit = unRendezVousDto({
      date: maintenant.plus({ day: 1 }).toJSDate(),
      type: CodeTypeRendezVous.INFORMATION_COLLECTIVE
    })
    animationsCollectivesPasseesAvecInscrits = unRendezVousDto({
      date: maintenant.minus({ day: 1 }).toJSDate(),
      type: CodeTypeRendezVous.INFORMATION_COLLECTIVE
    })
    await RendezVousSqlModel.bulkCreate([
      animationsCollectivesPasseesSansInscrit,
      animationsCollectivesFutureSansInscrit,
      animationsCollectivesPasseesAvecInscrits
    ])
    await LogModificationRendezVousSqlModel.bulkCreate([
      {
        id: '55497a9e-2d5b-4c7b-8032-8f38ac8c4592',
        idRendezVous: rendezVousDtoAGarder.id,
        date: maintenant.minus({ months: 13 }).toJSDate(),
        auteur: { id: 'test', nom: 'test', prenom: 'test' }
      },
      {
        id: 'b8b7237a-6912-415c-b2bc-e2e80b6e5aab',
        idRendezVous: rendezVousDtoAGarder.id,
        date: maintenant.minus({ months: 11 }).toJSDate(),
        auteur: { id: 'test', nom: 'test', prenom: 'test' }
      }
    ])
    await RendezVousJeuneAssociationSqlModel.create({
      idJeune: idJeuneAUpdateSonConseillerInitial,
      idRendezVous: animationsCollectivesPasseesAvecInscrits.id
    })
    await RechercheSqlModel.bulkCreate([
      uneRechercheDto({
        id: '149d80b2-a79d-46ba-a222-311d3b19d1b1',
        idJeune: idJeune2,
        dateCreation: maintenant.minus({ years: 3 }).toJSDate()
      }),
      uneRechercheDto({
        id: 'c3fe1f24-8d25-45be-be7d-0cda70bf23e1',
        idJeune: idJeune2,
        dateCreation: maintenant.minus({ years: 1 }).toJSDate()
      })
    ])
    await FavoriOffreEmploiSqlModel.bulkCreate([
      unFavoriOffreEmploi({
        idJeune: idJeune2,
        idOffre: 'id-offre-emploi-1',
        dateCreation: maintenant.minus({ month: 3 }).toJSDate()
      }),
      unFavoriOffreEmploi({
        id: 2,
        idJeune: idJeune2,
        idOffre: 'id-offre-emploi-2',
        dateCreation: maintenant.minus({ month: 6 }).toJSDate()
      })
    ])
    await FavoriOffreEngagementSqlModel.bulkCreate([
      unFavoriOffreEngagement({
        idJeune: idJeune2,
        idOffre: 'id-offre-engagement-1',
        dateCreation: maintenant.minus({ month: 3 }).toJSDate()
      }),
      unFavoriOffreEngagement({
        id: 2,
        idJeune: idJeune2,
        idOffre: 'id-offre-engagement-2',
        dateCreation: maintenant.minus({ month: 6 }).toJSDate()
      })
    ])
    await FavoriOffreImmersionSqlModel.bulkCreate([
      unFavoriOffreImmersion({
        idJeune: idJeune2,
        idOffre: 'id-offre-immersion-1',
        dateCreation: maintenant.minus({ month: 3 }).toJSDate()
      }),
      unFavoriOffreImmersion({
        id: 2,
        idJeune: idJeune2,
        idOffre: 'id-offre-immersion-2',
        dateCreation: maintenant.minus({ month: 6 }).toJSDate()
      })
    ])

    await ComptageJeuneSqlModel.bulkCreate([
      {
        idJeune: idJeune2,
        heuresDeclarees: 10,
        heuresValidees: 10,
        jourDebut: maintenant.toISODate(),
        jourFin: maintenant.toISODate(),
        dateMiseAJour: maintenant.minus({ hours: 25 }).toJSDate()
      },
      {
        idJeune: idJeune3,
        heuresDeclarees: 10,
        heuresValidees: 10,
        jourDebut: maintenant.toISODate(),
        jourFin: maintenant.toISODate(),
        dateMiseAJour: maintenant.minus({ hours: 2 }).toJSDate()
      }
    ])

    // Given - Actualités Milo
    await StructureMiloSqlModel.create({
      id: 'structure-milo-nettoyer',
      nomOfficiel: 'Structure Test Nettoyer',
      timezone: 'Europe/Paris'
    })
    await ActualiteMiloSqlModel.bulkCreate([
      {
        id: 'a1a1a1a1-0000-0000-0000-000000000001',
        idStructureMilo: 'structure-milo-nettoyer',
        idConseiller: 'con2',
        prenomNomConseiller: 'Jean Conseiller',
        titre: 'Actualité à supprimer',
        contenu: 'Contenu à supprimer',
        titreLien: null,
        lien: null,
        dateCreation: maintenant.minus({ months: 3, days: 1 }).toJSDate(),
        dateModification: null,
        dateSuppression: null
      },
      {
        id: 'a2a2a2a2-0000-0000-0000-000000000002',
        idStructureMilo: 'structure-milo-nettoyer',
        idConseiller: 'con2',
        prenomNomConseiller: 'Jean Conseiller',
        titre: 'Actualité à garder',
        contenu: 'Contenu à garder',
        titreLien: null,
        lien: null,
        dateCreation: maintenant
          .minus({ months: 3 })
          .plus({ days: 1 })
          .toJSDate(),
        dateModification: null,
        dateSuppression: null
      }
    ])

    // Given - Communications
    await PopulationSqlModel.create({
      id: 'population-nettoyer',
      description: null
    })
    const communicationTermineeDepuisPlusDe30Jours =
      await CommunicationSqlModel.create({
        idPopulation: 'population-nettoyer',
        destinataire: Communication.Destinataire.JEUNE,
        type: Communication.Type.NOTIFICATION,
        dateDebut: maintenant.minus({ days: 40 }).toJSDate(),
        dateFin: null,
        titre: 'Communication A',
        contenu: 'Contenu A',
        statutEnvoi: Communication.StatutEnvoi.ENVOYEE,
        envoiTermineLe: maintenant.minus({ days: 31 }).toJSDate(),
        echecsConsecutifs: 0,
        nbEnvoyees: 2,
        nbErreurs: 0,
        nbTokensInvalides: 0
      })
    const communicationTermineeDepuisMoinsDe30Jours =
      await CommunicationSqlModel.create({
        idPopulation: 'population-nettoyer',
        destinataire: Communication.Destinataire.JEUNE,
        type: Communication.Type.NOTIFICATION,
        dateDebut: maintenant.minus({ days: 10 }).toJSDate(),
        dateFin: null,
        titre: 'Communication B',
        contenu: 'Contenu B',
        statutEnvoi: Communication.StatutEnvoi.ENVOYEE,
        envoiTermineLe: maintenant.minus({ days: 10 }).toJSDate(),
        echecsConsecutifs: 0,
        nbEnvoyees: 1,
        nbErreurs: 0,
        nbTokensInvalides: 0
      })
    const communicationEnCours = await CommunicationSqlModel.create({
      idPopulation: 'population-nettoyer',
      destinataire: Communication.Destinataire.JEUNE,
      type: Communication.Type.NOTIFICATION,
      dateDebut: maintenant.minus({ days: 40 }).toJSDate(),
      dateFin: null,
      titre: 'Communication C',
      contenu: 'Contenu C',
      statutEnvoi: Communication.StatutEnvoi.EN_COURS,
      envoiTermineLe: null,
      echecsConsecutifs: 0,
      nbEnvoyees: null,
      nbErreurs: null,
      nbTokensInvalides: null
    })
    await CommunicationEnvoiSqlModel.bulkCreate([
      {
        idCommunication: communicationTermineeDepuisPlusDe30Jours.id,
        idJeune: idJeune2,
        statut: CommunicationEnvoi.Statut.ENVOYEE,
        dateTraitement: maintenant.minus({ days: 31 }).toJSDate()
      },
      {
        idCommunication: communicationTermineeDepuisPlusDe30Jours.id,
        idJeune: idJeune3,
        statut: CommunicationEnvoi.Statut.ENVOYEE,
        dateTraitement: maintenant.minus({ days: 31 }).toJSDate()
      },
      {
        idCommunication: communicationTermineeDepuisMoinsDe30Jours.id,
        idJeune: idJeune2,
        statut: CommunicationEnvoi.Statut.ENVOYEE,
        dateTraitement: maintenant.minus({ days: 10 }).toJSDate()
      },
      {
        idCommunication: communicationEnCours.id,
        idJeune: idJeune2,
        statut: CommunicationEnvoi.Statut.EN_COURS,
        dateTraitement: null
      }
    ])

    // Given - Explorations d'orientation
    await ReferentielRomeFicheMetierSqlModel.create(uneFicheMetierRomeDto())
    await OrientationExplorationSqlModel.bulkCreate([
      {
        id: idExplorationASupprimer,
        idJeune: idJeune2,
        idInvite: null,
        structure: 'MILO',
        dispositif: 'CEJ',
        versionAlgo: 'v0',
        nbCandidates: 120,
        entrees: { codesCentreInteret: ['1', '2', '3'] },
        resultat: null,
        dateCreation: maintenant.minus({ years: 2, days: 1 }).toJSDate(),
        dateResultat: null
      },
      {
        id: idExplorationAGarder,
        idJeune: idJeune2,
        idInvite: null,
        structure: 'MILO',
        dispositif: 'CEJ',
        versionAlgo: 'v0',
        nbCandidates: 120,
        entrees: { codesCentreInteret: ['1', '2', '3'] },
        resultat: null,
        dateCreation: maintenant
          .minus({ years: 2 })
          .plus({ days: 1 })
          .toJSDate(),
        dateResultat: null
      }
    ])
    await OrientationPropositionSqlModel.bulkCreate([
      {
        id: idPropositionASupprimer,
        idExploration: idExplorationASupprimer,
        ordre: 1,
        codeRome: 'A1101',
        dateMajFiche: maintenant.minus({ days: 2 }).toJSDate(),
        raisons: ['1'],
        decision: null,
        dateDecision: null
      },
      {
        id: idPropositionAGarder,
        idExploration: idExplorationAGarder,
        ordre: 1,
        codeRome: 'A1101',
        dateMajFiche: maintenant.minus({ days: 2 }).toJSDate(),
        raisons: ['1'],
        decision: null,
        dateDecision: null
      }
    ])

    // When
    stats = await nettoyerLesDonneesJobHandler.handle()
  })

  describe('jeunes', () => {
    it('supprime les jeunes inactifs depuis plus de 2 ans, y compris jamais connectés', async () => {
      // Then
      const jeunes = await JeuneSqlModel.findAll()
      expect(
        (stats.resultat as { nombreJeunesSupprimes: number })
          .nombreJeunesSupprimes
      ).to.equal(2)
      expect(jeunes.map(jeune => jeune.id)).to.have.members([
        idJeuneAUpdateSonConseillerInitial,
        idJeune2,
        idJeune3,
        idJeuneJamaisConnecteRecent
      ])
    })

    it('supprime le compte IdP et le chat de chaque jeune supprimé avant la fin du job', () => {
      // Then
      const idsJeunesSupprimes = [
        'idJeuneASupprimer',
        'idJeuneJamaisConnecteAncien',
        'idJeuneASupprimerConseillerEstInactif'
      ]
      for (const idJeune of idsJeunesSupprimes) {
        expect(
          authentificationRepository.deleteUtilisateurIdp
        ).to.have.been.calledWith(idJeune)
        expect(chatRepository.supprimerChat).to.have.been.calledWith(idJeune)
      }
    })
  })

  describe('conseillers', () => {
    it('supprime les conseillers de plus de 2 ans', async () => {
      // Then
      const conseillers = await ConseillerSqlModel.findAll()
      const jeune = await JeuneSqlModel.findByPk(
        idJeuneAUpdateSonConseillerInitial
      )
      expect(
        (
          stats.resultat as {
            nombreConseillersSupprimes: number
          }
        ).nombreConseillersSupprimes
      ).to.equal(1)
      expect(
        (
          stats.resultat as {
            nombreJeunesSupprimesConseillerInactif: number
          }
        ).nombreJeunesSupprimesConseillerInactif
      ).to.equal(1)
      expect(conseillers.length).to.equal(1)
      expect(conseillers[0].id).to.equal('con2')
      expect(jeune?.idConseillerInitial).to.be.null()
    })
  })

  describe('archives', () => {
    it('supprime les archives de plus de 2 ans', async () => {
      // Then
      const archives = await ArchiveJeuneSqlModel.findAll()
      expect(archives).to.have.length(1)
      expect(archives[0].idJeune).to.equal('idJeuneAGarder')
    })
  })

  describe('logs api partenaires', () => {
    it('supprime les logs de plus de deux semaines', async () => {
      // Then
      const logs = await CacheApiPartenaireSqlModel.findAll()
      expect(logs).to.have.length(1)
      expect(logs[0].pathPartenaire).to.equal('pathAGarder')
    })
  })

  describe('suivi jobs', () => {
    it('supprime les données de plus de deux jours', async () => {
      // Then
      const suivi = await SuiviJobSqlModel.findAll()
      expect(suivi).to.have.length(1)
      expect(suivi[0].id).to.equal(2)
    })
  })

  describe('rendez-vous supprimés', () => {
    it('supprime les LogModificationRDV de plus de 1 an', async () => {
      // Then
      const logs = await LogModificationRendezVousSqlModel.findAll()
      expect(logs.length).to.equal(1)
      expect(
        (stats.resultat as { nombreHistoriqueRdvSupprimes: number })
          .nombreHistoriqueRdvSupprimes
      ).to.equal(1)
    })
    it('supprime les rendez-vous passés il y à plus de 3 mois et source = MILO', async () => {
      // Then
      const rendezVousApresNettoyage = await RendezVousSqlModel.findByPk(
        rendezVousDtoMiloASupprimer.id
      )
      const rendezVousAvecDateRecenteApresNettoyage =
        await RendezVousSqlModel.findByPk(rendezVousDtoAvecUneDateRecente.id)
      expect(rendezVousMiloAvantNettoyage).not.to.be.null()
      expect(rendezVousAvecDateRecenteApresNettoyage).not.to.be.null()
      expect(rendezVousApresNettoyage).to.be.null()
    })

    it('supprime les rendez-vous archivés de plus de six mois', async () => {
      // Then
      const rendezVousApresNettoyage = await RendezVousSqlModel.findByPk(
        rendezVousDto.id
      )
      const rendezVousSansDateSuppressionApresNettoyage =
        await RendezVousSqlModel.findByPk(rendezVousDtoAGarder.id)
      expect(rendezVousAvantNettoyage).not.to.be.null()
      expect(rendezVousSansDateSuppressionApresNettoyage).not.to.be.null()
      expect(rendezVousApresNettoyage).to.be.null()
    })
  })

  describe('jeune', () => {
    it('met à null pushToken pour jeunes sans activité depuis plus de 60 jours', async () => {
      // Then
      const jeuneActif = await JeuneSqlModel.findByPk(
        idJeuneAUpdateSonConseillerInitial
      )
      const jeuneActifDepuis59Jours = await JeuneSqlModel.findByPk(idJeune2)
      const jeuneInactifDepuis62Jours = await JeuneSqlModel.findByPk(idJeune3)
      expect(jeuneActif?.pushNotificationToken).to.equal('token')
      expect(jeuneActifDepuis59Jours?.pushNotificationToken).to.equal('token')
      expect(jeuneInactifDepuis62Jours?.pushNotificationToken).to.be.null()
    })
  })

  describe('invité', () => {
    it('met à null pushToken pour invités sans activité depuis plus de 60 jours', async () => {
      // Then
      const inviteActif = await JeuneInviteSqlModel.findByPk('invite-actif')
      const inviteInactif = await JeuneInviteSqlModel.findByPk('invite-inactif')
      expect(inviteActif!.pushNotificationToken).to.equal('token')
      expect(inviteInactif!.pushNotificationToken).to.be.null()
      expect(
        (stats.resultat as { nombreTokensInvitesNettoyes: number })
          .nombreTokensInvitesNettoyes
      ).to.equal(1)
    })
  })

  describe('actions', () => {
    it('supprime les action arrivées à échance il y a plus de 2 ans', async () => {
      // Then
      const actionsApresNettoyage = await ActionSqlModel.findAll()
      expect(actionsApresNettoyage.length).to.equal(1)
    })
  })

  describe('recherche', () => {
    it('supprime les recherches de plus de 2 ans', async () => {
      // Then
      const recherchesApresNettoyage = await RechercheSqlModel.findAll()
      expect(recherchesApresNettoyage.length).to.equal(1)
      expect(
        (stats.resultat as { nombreRecherchesSupprimees: number })
          .nombreRecherchesSupprimees
      ).to.equal(1)
    })
  })
  describe('favoris emploi', () => {
    it('supprime les favoris emploi de plus de 6 mois', async () => {
      // Then
      const favorisEmploiApresNettoyage =
        await FavoriOffreEmploiSqlModel.findAll()
      expect(favorisEmploiApresNettoyage.length).to.equal(1)
      expect(
        (stats.resultat as { nombreFavorisEmploiSupprimes: number })
          .nombreFavorisEmploiSupprimes
      ).to.equal(1)
    })
  })

  describe('favoris Engagement', () => {
    it('supprime les favoris Engagement de plus de 6 mois', async () => {
      // Then
      const favorisEngagementApresNettoyage =
        await FavoriOffreEngagementSqlModel.findAll()
      expect(favorisEngagementApresNettoyage.length).to.equal(1)
      expect(
        (stats.resultat as { nombreFavorisEngagementSupprimes: number })
          .nombreFavorisEngagementSupprimes
      ).to.equal(1)
    })
  })

  describe('favoris Immersion', () => {
    it('supprime les favoris Immersion de plus de 6 mois', async () => {
      // Then
      const favorisImmersionApresNettoyage =
        await FavoriOffreImmersionSqlModel.findAll()
      expect(favorisImmersionApresNettoyage.length).to.equal(1)
      expect(
        (stats.resultat as { nombreFavorisImmersionSupprimes: number })
          .nombreFavorisImmersionSupprimes
      ).to.equal(1)
    })
  })

  describe('notifs', () => {
    it('supprime les notifs de plus de 8 jours', async () => {
      // Then
      const notifsApresNettoyage = await NotificationJeuneSqlModel.findAll()
      expect(notifsApresNettoyage.length).to.equal(1)
      expect(
        (stats.resultat as { nombreNotificationsJeuneSupprimes: number })
          .nombreNotificationsJeuneSupprimes
      ).to.equal(1)
    })
  })

  describe('animations collectives', () => {
    it('clôt les animations collectives passées sans incrit', async () => {
      const animationsApresNettoyage = await RendezVousSqlModel.findAll({
        where: {
          dateCloture: null,
          type: {
            [Op.in]: TYPES_ANIMATIONS_COLLECTIVES
          }
        }
      })

      expect(animationsApresNettoyage.map(({ id }) => id)).to.deep.equal(
        [
          animationsCollectivesFutureSansInscrit,
          animationsCollectivesPasseesAvecInscrits
        ].map(({ id }) => id)
      )
    })
  })

  describe('comptages', () => {
    it('supprime les comptages de plus de 24h', async () => {
      // Then
      const comptagesApresNettoyage = await ComptageJeuneSqlModel.findAll()
      expect(comptagesApresNettoyage.length).to.equal(1)
      expect(
        (stats.resultat as { nombreComptageJeuneSupprimes: number })
          .nombreComptageJeuneSupprimes
      ).to.equal(1)
    })
  })

  describe('actualites milo', () => {
    it('supprime les actualités créées il y a plus de 3 mois', async () => {
      // Then
      const actualiteASupprimer = await ActualiteMiloSqlModel.findOne({
        where: { id: 'a1a1a1a1-0000-0000-0000-000000000001' }
      })
      const actualiteAGarder = await ActualiteMiloSqlModel.findOne({
        where: { id: 'a2a2a2a2-0000-0000-0000-000000000002' }
      })
      expect(actualiteASupprimer).to.be.null()
      expect(actualiteAGarder).not.to.be.null()
      expect(
        (stats.resultat as { nombreActualitesMiloSupprimees: number })
          .nombreActualitesMiloSupprimees
      ).to.equal(1)
    })
  })

  describe('communications', () => {
    it('supprime le détail des envois de communications terminées depuis plus de 30 jours', async () => {
      // Then
      expect(await CommunicationEnvoiSqlModel.count()).to.equal(2)
      expect(
        (
          stats.resultat as {
            nombreEnvoisCommunicationSupprimes: number
          }
        ).nombreEnvoisCommunicationSupprimes
      ).to.equal(2)
    })
  })

  describe("explorations d'orientation", () => {
    it('supprime les explorations créées il y a plus de 2 ans avec leurs propositions', async () => {
      // Then
      expect(
        await OrientationExplorationSqlModel.findByPk(idExplorationASupprimer)
      ).to.be.null()
      expect(
        await OrientationPropositionSqlModel.findByPk(idPropositionASupprimer)
      ).to.be.null()
      expect(
        await OrientationExplorationSqlModel.findByPk(idExplorationAGarder)
      ).not.to.be.null()
      expect(
        await OrientationPropositionSqlModel.findByPk(idPropositionAGarder)
      ).not.to.be.null()
      expect(
        (stats.resultat as { nombreExplorationsOrientationSupprimees: number })
          .nombreExplorationsOrientationSupprimees
      ).to.equal(1)
    })
  })

  describe('gestion des erreurs', () => {
    let statsAvecErreurs: SuiviJob
    let sandbox2: SinonSandbox
    const idJeuneDontLeChatEchoue = 'jeune-chat-en-echec'

    before(async () => {
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: idJeuneDontLeChatEchoue,
          dateDerniereConnexion: maintenant
            .minus({ years: 2, days: 2 })
            .toJSDate(),
          idConseiller: undefined
        })
      )
      chatRepository.supprimerChat.rejects(new Error('Firebase erreur'))
      sandbox2 = createSandbox()
      sandbox2
        .stub(ActualiteMiloSqlModel, 'destroy')
        .rejects(new Error('DB erreur'))
      sandbox2
        .stub(ComptageJeuneSqlModel, 'destroy')
        .rejects(new Error('DB erreur'))
      sandbox2
        .stub(RechercheSqlModel, 'destroy')
        .rejects(new Error('DB erreur'))
      sandbox2
        .stub(FavoriOffreEmploiSqlModel, 'destroy')
        .rejects(new Error('DB erreur'))
      sandbox2
        .stub(FavoriOffreEngagementSqlModel, 'destroy')
        .rejects(new Error('DB erreur'))
      sandbox2
        .stub(FavoriOffreImmersionSqlModel, 'destroy')
        .rejects(new Error('DB erreur'))
      sandbox2
        .stub(NotificationJeuneSqlModel, 'destroy')
        .rejects(new Error('DB erreur'))

      const handlerAvecErreurs = new NettoyerLesDonneesJobHandler(
        dateService,
        suiviJobService,
        getDatabase().sequelize,
        authentificationRepository,
        chatRepository
      )
      statsAvecErreurs = await handlerAvecErreurs.handle()
    })

    after(() => {
      sandbox2.restore()
      chatRepository.supprimerChat.resolves()
    })

    it('supprime le jeune même si la suppression de son chat échoue', async () => {
      expect(await JeuneSqlModel.findByPk(idJeuneDontLeChatEchoue)).to.be.null()
    })

    it('continue les opérations suivantes et comptabilise les erreurs', () => {
      expect(statsAvecErreurs.succes).to.equal(true)
      expect(statsAvecErreurs.nbErreurs).to.equal(7)
    })
  })
})
