import { DateTime } from 'luxon'
import { uneArchiveJeuneMetadonnees } from 'test/fixtures/archiveJeune.fixture'
import { uneDatetime, uneDatetimeLocale } from 'test/fixtures/date.fixture'
import { MauvaiseCommandeError } from '../../../src/building-blocks/types/domain-error'
import {
  emptySuccess,
  failure
} from '../../../src/building-blocks/types/result'
import { Action } from '../../../src/domain/action/action'
import { ArchiveJeune } from '../../../src/domain/archive-jeune'
import { Recherche } from '../../../src/domain/offre/recherche/recherche'
import { FirebaseClient } from '../../../src/infrastructure/clients/firebase-client'
import { ArchiveJeuneSqlRepository } from '../../../src/infrastructure/repositories/archive-jeune-sql.repository.db'
import { OffresEmploiHttpSqlRepository } from '../../../src/infrastructure/repositories/offre/offre-emploi-http-sql.repository.db'
import { FavorisOffresImmersionSqlRepository } from '../../../src/infrastructure/repositories/offre/offre-immersion-http-sql.repository.db'
import { OffreServiceCiviqueHttpSqlRepository } from '../../../src/infrastructure/repositories/offre/offre-service-civique-http.repository.db'
import { RechercheSqlRepository } from '../../../src/infrastructure/repositories/offre/recherche/recherche-sql.repository.db'
import { ActionSqlModel } from '../../../src/infrastructure/sequelize/models/action.sql-model'
import { ArchiveJeuneSqlModel } from '../../../src/infrastructure/sequelize/models/archive-jeune.sql-model'
import {
  CommentaireDto,
  CommentaireSqlModel
} from '../../../src/infrastructure/sequelize/models/commentaire.sql-model'
import { ConseillerSqlModel } from '../../../src/infrastructure/sequelize/models/conseiller.sql-model'
import { JeuneSqlModel } from '../../../src/infrastructure/sequelize/models/jeune.sql-model'
import { RendezVousJeuneAssociationSqlModel } from '../../../src/infrastructure/sequelize/models/rendez-vous-jeune-association.sql-model'
import { RendezVousSqlModel } from '../../../src/infrastructure/sequelize/models/rendez-vous.sql-model'
import { StructureMiloSqlModel } from '../../../src/infrastructure/sequelize/models/structure-milo.sql-model'
import {
  TransfertConseillerDto,
  TransfertConseillerSqlModel
} from '../../../src/infrastructure/sequelize/models/transfert-conseiller.sql-model'
import { TransactionSqlService } from '../../../src/infrastructure/sequelize/transaction-sql.service.db'
import { AsSql } from '../../../src/infrastructure/sequelize/types'
import { unCommentaire } from '../../fixtures/action.fixture'
import { uneOffreEmploi } from '../../fixtures/offre-emploi.fixture'
import { unFavoriOffreImmersion } from '../../fixtures/offre-immersion.fixture'
import { uneOffreServiceCivique } from '../../fixtures/offre-service-civique.fixture'
import {
  criteresImmersionNice,
  uneRecherche
} from '../../fixtures/recherche.fixture'
import { uneActionDto } from '../../fixtures/sql-models/action.sql-model'
import { unConseillerDto } from '../../fixtures/sql-models/conseiller.sql-model'
import { unJeuneDto } from '../../fixtures/sql-models/jeune.sql-model'
import { unRendezVousDto } from '../../fixtures/sql-models/rendez-vous.sql-model'
import { uneStructureMiloDto } from '../../fixtures/sql-models/structureMilo.sql-model'
import { expect, stubClass } from '../../utils'
import {
  DatabaseForTesting,
  getDatabase
} from '../../utils/database-for-testing'
import MotifSuppressionSupport = ArchiveJeune.MotifSuppressionSupport
import MotifSuppression = ArchiveJeune.MotifSuppression

const idStructureMilo = 'test'

describe('ArchiveJeuneSqlRepository', () => {
  let database: DatabaseForTesting

  let rechercheSqlRepository: RechercheSqlRepository
  const firebaseClient = stubClass(FirebaseClient)
  firebaseClient.getChatAArchiver.resolves([])
  const archiveJeuneSqlRepository = new ArchiveJeuneSqlRepository(
    firebaseClient
  )
  const premierConseillerDto = unConseillerDto({
    id: '1169709f-ca18-40d2-844a-c8b3a5df5af6',
    prenom: 'Bob',
    nom: 'Lenon'
  })
  const secondConseillerDto = unConseillerDto({
    id: '361cfcd4-d18c-4530-b4b8-c16d488aff0c'
  })
  const jeuneDto = unJeuneDto({
    idConseiller: secondConseillerDto.id
  })
  const now = DateTime.fromISO('2023-04-17T12:00:00Z')

  before(async () => {
    database = getDatabase()
    rechercheSqlRepository = new RechercheSqlRepository(database.sequelize)
  })

  beforeEach(async () => {
    await database.cleanPG()
  })

  describe('archiver', () => {
    let archiveJeuneSql: ArchiveJeuneSqlModel | null
    let metadonnees: ArchiveJeune.Metadonnees

    const offresEmploiHttpSqlRepository = new OffresEmploiHttpSqlRepository()
    const offresImmersionRepository = new FavorisOffresImmersionSqlRepository()
    const offreServiceCiviqueHttpSqlRepository =
      new OffreServiceCiviqueHttpSqlRepository()

    beforeEach(async () => {
      // Given
      await ConseillerSqlModel.upsert(premierConseillerDto)
      await ConseillerSqlModel.upsert(secondConseillerDto)
      await StructureMiloSqlModel.create(
        uneStructureMiloDto({ id: idStructureMilo })
      )
      await JeuneSqlModel.upsert({ ...jeuneDto, idStructureMilo })

      const unTransfertDto: AsSql<TransfertConseillerDto> = {
        id: '070fa845-7316-496e-b96c-b69c2a1f4ce8',
        dateTransfert: new Date('2022-04-02T03:24:00Z'),
        idJeune: jeuneDto.id,
        idConseillerCible: secondConseillerDto.id,
        idConseillerSource: premierConseillerDto.id,
        idConseillerQuiTransfert: null,
        emailJeune: 'plop',
        typeTransfert: null
      }
      await TransfertConseillerSqlModel.creer(unTransfertDto)

      const idAction = 'ac4f4b46-672b-4155-9fad-fa4746740e9e'
      const actionDto = uneActionDto({
        id: idAction,
        statut: Action.Statut.EN_COURS,
        idJeune: jeuneDto.id
      })
      await ActionSqlModel.creer(actionDto)

      const commentaire = unCommentaire({ idAction })
      const commentaireDto: AsSql<CommentaireDto> = {
        ...commentaire,
        date: commentaire.date.toJSDate()
      }
      await CommentaireSqlModel.create(commentaireDto)

      const unRendezVous = unRendezVousDto({
        id: '6c242fa0-804f-11ec-a8a3-0242ac120002'
      })
      await RendezVousSqlModel.create(unRendezVous)
      await RendezVousJeuneAssociationSqlModel.create({
        idRendezVous: unRendezVous.id,
        idJeune: jeuneDto.id
      })

      await offresEmploiHttpSqlRepository.save({
        idBeneficiaire: jeuneDto.id,
        dateCreation: now,
        offre: uneOffreEmploi()
      })
      await offresImmersionRepository.save({
        idBeneficiaire: jeuneDto.id,
        dateCreation: now,
        offre: unFavoriOffreImmersion()
      })
      await offreServiceCiviqueHttpSqlRepository.save({
        idBeneficiaire: jeuneDto.id,
        dateCreation: now,
        offre: uneOffreServiceCivique()
      })

      // When
      await rechercheSqlRepository.save(
        uneRecherche({
          idJeune: jeuneDto.id,
          type: Recherche.Type.OFFRES_IMMERSION,
          criteres: criteresImmersionNice,
          dateCreation: uneDatetimeLocale(),
          dateDerniereRecherche: uneDatetimeLocale()
        })
      )

      metadonnees = {
        idJeune: jeuneDto.id,
        motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE,
        commentaire: 'Il a loupé un rdv',
        nomJeune: jeuneDto.nom,
        prenomJeune: jeuneDto.prenom,
        structure: jeuneDto.structure,
        dispositif: jeuneDto.dispositif!,
        idPartenaire: jeuneDto.idPartenaire!,
        email: jeuneDto.email!,
        dateCreation: new Date('2022-01-05T09:23:00Z'),
        datePremiereConnexion: new Date('2022-01-06T09:23:00Z'),
        dateDerniereConnexion: new Date('2022-06-20T09:23:00Z'),
        dateFinAccompagnement: new Date('2022-07-01T09:23:00Z'),
        dateArchivage: new Date('2022-07-05T09:23:00Z')
      }
      await archiveJeuneSqlRepository.archiver(metadonnees)

      // When
      archiveJeuneSql = await ArchiveJeuneSqlModel.findOne({
        where: { idJeune: jeuneDto.id }
      })
    })

    it("failure quand le jeune n'existe plus", async () => {
      // Given
      metadonnees = {
        idJeune: 'introuvable',
        motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE,
        commentaire: 'Il a loupé un rdv',
        nomJeune: jeuneDto.nom,
        prenomJeune: jeuneDto.prenom,
        structure: jeuneDto.structure,
        dispositif: jeuneDto.dispositif!,
        email: jeuneDto.email!,
        dateCreation: new Date('2022-01-05T09:23:00Z'),
        datePremiereConnexion: new Date('2022-01-06T09:23:00Z'),
        dateArchivage: new Date('2022-07-05T09:23:00Z')
      }

      // When
      const result = await archiveJeuneSqlRepository.archiver(metadonnees)

      // Then
      expect(result).to.deep.equal(
        failure(new MauvaiseCommandeError('Jeune déjà supprimé'))
      )
    })

    it('crée une archive avec les métadonnées', () => {
      // Then
      expect(archiveJeuneSql!.idJeune).to.equal(jeuneDto.id)
      expect(archiveJeuneSql!.nom).to.equal(jeuneDto.nom)
      expect(archiveJeuneSql!.prenom).to.equal(jeuneDto.prenom)
      expect(archiveJeuneSql!.email).to.equal(jeuneDto.email)
      expect(archiveJeuneSql!.dateArchivage).to.deep.equal(
        metadonnees.dateArchivage
      )
      expect(archiveJeuneSql!.dateCreation).to.deep.equal(
        metadonnees.dateCreation
      )
      expect(archiveJeuneSql!.datePremiereConnexion).to.deep.equal(
        metadonnees.datePremiereConnexion
      )
      expect(archiveJeuneSql!.dateDerniereConnexion).to.deep.equal(
        metadonnees.dateDerniereConnexion
      )
      expect(archiveJeuneSql!.motif).to.equal(metadonnees.motif)
      expect(archiveJeuneSql!.commentaire).to.equal(metadonnees.commentaire)
      expect(archiveJeuneSql!.idPartenaire).to.equal(metadonnees.idPartenaire)
      expect(archiveJeuneSql!.idStructureMilo).to.equal(idStructureMilo)
    })

    it('conserve les archives précédentes du même jeune en cas de ré-archivage', async () => {
      // When
      await archiveJeuneSqlRepository.archiver({
        ...metadonnees,
        motif: ArchiveJeune.MotifSuppressionSupport.SUPPORT,
        dateArchivage: new Date('2023-01-01T09:23:00Z')
      })

      // Then
      const archives = await ArchiveJeuneSqlModel.findAll({
        where: { idJeune: jeuneDto.id }
      })
      expect(archives).to.have.length(2)
    })

    it('sauvegarde le dernier conseiller', () => {
      // Then
      expect(archiveJeuneSql!.donnees!.dernierConseiller).to.deep.equal({
        nom: 'Tavernier',
        prenom: 'Nils'
      })
    })

    it("génère l'historique des conseillers", () => {
      // Then
      expect(archiveJeuneSql!.donnees!.historiqueConseillers).to.deep.equal([
        {
          conseillerCible: {
            nom: 'Tavernier',
            prenom: 'Nils'
          },
          conseillerSource: {
            nom: 'Lenon',
            prenom: 'Bob'
          },
          dateDeTransfert: '2022-04-02T03:24:00.000Z'
        }
      ])
    })

    it('sauvegarde les actions', () => {
      // Then
      expect(archiveJeuneSql!.donnees!.actions).to.deep.equal([
        {
          description: "Description de l'action",
          contenu: "Contenu de l'action",
          creePar: 'CONSEILLER',
          dateActualisation: '2021-11-11T08:03:30.000Z',
          dateCreation: '2021-11-11T08:03:30.000Z',
          dateEcheance: '2021-11-11T08:03:30.000Z',
          statut: 'in_progress',
          commentaires: [
            {
              date: uneDatetime().toUTC().toISO(),
              message: unCommentaire().message,
              creePar: 'CONSEILLER'
            }
          ]
        }
      ])
    })

    it('sauvegarde les rendez vous', () => {
      // Then
      expect(archiveJeuneSql!.donnees!.rendezVous).to.deep.equal([
        {
          commentaire: 'commentaire',
          date: '2021-11-11T08:03:30.000Z',
          duree: 30,
          modalite: 'modalite',
          presenceConseiller: true,
          sousTitre: 'sous titre',
          titre: 'rdv',
          type: 'ENTRETIEN_INDIVIDUEL_CONSEILLER'
        }
      ])
    })

    it('sauvegarde les favoris', () => {
      // Then
      expect(archiveJeuneSql!.donnees!.favoris).to.deep.equal({
        offresEmploi: [
          {
            alternance: false,
            duree: 'Temps plein',
            id: '123DXPM',
            localisation: {
              codePostal: '77185',
              commune: '77258',
              nom: '77 - LOGNES'
            },
            nomEntreprise: 'RH TT INTERIM',
            titre: 'Technicien / Technicienne en froid et climatisation',
            typeContrat: 'MIS'
          }
        ],
        offresImmersions: [
          {
            id: '123ABC',
            metier: 'Mécanicien',
            nomEtablissement: 'Mécanique du Rhône',
            secteurActivite: 'Industrie auto',
            ville: 'Lyon'
          }
        ],
        offresServiceCivique: [
          {
            dateDeDebut: '2022-02-17T10:00:00.000Z',
            domaine: 'Informatique',
            id: 'unId',
            organisation: 'orga de ouf',
            titre: 'unTitre',
            ville: 'paris'
          }
        ]
      })
    })

    it('sauvegarde les recherches', () => {
      // Then
      expect(archiveJeuneSql!.donnees!.recherches).to.deep.equal([
        {
          criteres: {
            distance: 15,
            lat: 43.68720052287055,
            lon: 7.237724249725603,
            rome: 'string'
          },
          dateCreation: uneDatetimeLocale().toISO(),
          dateDerniereRecherche: uneDatetimeLocale().toISO(),
          etat: 'SUCCES',
          id: '219e8ba5-cd88-4027-9828-55e8ca99a236',
          idJeune: 'ABCDE',
          localisation: 'Paris',
          metier: 'Boulanger',
          titre: 'Boulanger en alternance',
          type: 'OFFRES_IMMERSION'
        }
      ])
    })

    it('sauvegarde les messages', () => {
      // Then
      expect(archiveJeuneSql!.donnees!.messages).to.deep.equal([])
    })

    describe('quand le jeune a un chat', () => {
      const message: ArchiveJeune.Message = {
        contenu: 'Bonjour',
        date: '2022-07-01T09:23:00.000Z',
        envoyePar: 'jeune',
        type: 'MESSAGE'
      }

      afterEach(() => {
        firebaseClient.getChatAArchiver.reset()
        firebaseClient.getChatAArchiver.resolves([])
      })

      it('archive les messages du chat, le sub et le conseiller, sans étape de nettoyage', async () => {
        // Given
        firebaseClient.getChatAArchiver
          .withArgs(jeuneDto.id)
          .resolves([message])
        const dateArchivage = new Date('2023-01-01T09:23:00Z')

        // When
        await archiveJeuneSqlRepository.archiver({
          ...metadonnees,
          dateArchivage
        })

        // Then
        const archive = await ArchiveJeuneSqlModel.findOne({
          where: { idJeune: jeuneDto.id, dateArchivage }
        })
        expect(archive!.donnees!.messages).to.deep.equal([message])
        expect(archive!.idAuthentification).to.equal(
          jeuneDto.idAuthentification
        )
        expect(archive!.idConseiller).to.equal(secondConseillerDto.id)
        expect(archive!.nettoyageIdp).to.be.null()
        expect(archive!.nettoyageChat).to.be.null()
      })
    })
  })

  describe('.findById(idArchive)', () => {
    beforeEach(async () => {
      await ConseillerSqlModel.upsert(secondConseillerDto)
      await JeuneSqlModel.upsert(jeuneDto)
      await archiveJeuneSqlRepository.archiver(
        uneArchiveJeuneMetadonnees({ idJeune: jeuneDto.id })
      )
    })

    it("retourne true quand l'archive existe", async () => {
      // Given
      const archive = await ArchiveJeuneSqlModel.findOne({
        where: { idJeune: jeuneDto.id }
      })

      // When
      const result = await archiveJeuneSqlRepository.findById(archive!.id)

      // Then
      expect(result).to.be.true()
    })

    it("retourne false quand l'archive n'existe pas", async () => {
      // When
      const result = await archiveJeuneSqlRepository.findById(0)

      // Then
      expect(result).to.be.false()
    })
  })

  describe('.delete(idArchive)', () => {
    beforeEach(async () => {
      await ConseillerSqlModel.upsert(secondConseillerDto)
      await JeuneSqlModel.upsert(jeuneDto)
      await archiveJeuneSqlRepository.archiver(
        uneArchiveJeuneMetadonnees({ idJeune: jeuneDto.id })
      )
    })
    it("supprime l'archive de la db", async () => {
      // Given
      const archive = await ArchiveJeuneSqlModel.findOne({
        where: { idJeune: jeuneDto.id }
      })

      // When
      await archiveJeuneSqlRepository.delete(archive!.id)
      const archiveTrouvee = await ArchiveJeuneSqlModel.findByPk(archive!.id)

      // Then
      expect(archive).not.to.be.null()
      expect(archiveTrouvee).to.be.null()
    })
  })

  describe('.getIdsArchivesBefore()', () => {
    const maintenant = uneDatetime()
    const deuxAnsPlusTot = uneDatetime().minus({ years: 2 }).toJSDate()

    const archiveRecente = uneArchiveJeuneMetadonnees({
      idJeune: jeuneDto.id,
      dateArchivage: maintenant.minus({ years: 1 }).toJSDate()
    })
    const archiveOld1 = uneArchiveJeuneMetadonnees({
      idJeune: 'bb',
      dateArchivage: maintenant.minus({ years: 2 }).toJSDate()
    })
    const archiveOld2 = uneArchiveJeuneMetadonnees({
      idJeune: 'cc',
      dateArchivage: maintenant.minus({ years: 4 }).toJSDate()
    })

    beforeEach(async () => {
      await ConseillerSqlModel.upsert(secondConseillerDto)
      await JeuneSqlModel.upsert(jeuneDto)
      await JeuneSqlModel.upsert(
        unJeuneDto({ id: 'bb', idConseiller: secondConseillerDto.id })
      )
      await JeuneSqlModel.upsert(
        unJeuneDto({ id: 'cc', idConseiller: secondConseillerDto.id })
      )
    })

    it('retourne tableau vide quand aucune archive à supprimer', async () => {
      // Given
      await archiveJeuneSqlRepository.archiver(archiveRecente)

      // When
      const results =
        await archiveJeuneSqlRepository.getIdsArchivesBefore(deuxAnsPlusTot)
      // Then
      expect(results).to.deep.equal([])
    })
    it("retourne les archives créées il y'a plus de 2 ans seulement", async () => {
      // Given
      await archiveJeuneSqlRepository.archiver(archiveRecente)
      await archiveJeuneSqlRepository.archiver(archiveOld1)
      await archiveJeuneSqlRepository.archiver(archiveOld2)

      // When
      const results =
        await archiveJeuneSqlRepository.getIdsArchivesBefore(deuxAnsPlusTot)
      // Then
      expect(results.length).to.equal(2)
    })
  })
  describe('.trouverArchiveAvecMotif()', () => {
    it("retourne la population de l'archive si le bénéficiaire est archivé avec le motif renseigné", async () => {
      // Given
      const jeuneDto = unJeuneDto({
        id: 'j1',
        idConseiller: secondConseillerDto.id,
        email: 'j1@mail.fr'
      })
      const jeuneSecondDto = unJeuneDto({
        id: 'j2',
        idConseiller: secondConseillerDto.id,
        email: 'j2@mail.fr'
      })
      await ConseillerSqlModel.creer(secondConseillerDto)
      await JeuneSqlModel.creer(jeuneDto)
      await JeuneSqlModel.creer(jeuneSecondDto)
      await archiveJeuneSqlRepository.archiver(
        uneArchiveJeuneMetadonnees({
          idJeune: jeuneDto.id,
          motif: MotifSuppressionSupport.MIGRATION,
          email: jeuneDto.email!,
          idPopulation: 'POP_PASS_EMPLOI'
        })
      )
      await archiveJeuneSqlRepository.archiver(
        uneArchiveJeuneMetadonnees({
          idJeune: jeuneSecondDto.id,
          motif: MotifSuppression.AUTRE,
          email: jeuneSecondDto.email!
        })
      )

      // When / Then
      expect(
        await archiveJeuneSqlRepository.trouverArchiveAvecMotif(
          jeuneDto.email!,
          MotifSuppressionSupport.MIGRATION
        )
      ).to.deep.equal({ idPopulation: 'POP_PASS_EMPLOI' })
      expect(
        await archiveJeuneSqlRepository.trouverArchiveAvecMotif(
          jeuneSecondDto.email!,
          MotifSuppressionSupport.MIGRATION
        )
      ).to.be.undefined()
      expect(
        await archiveJeuneSqlRepository.trouverArchiveAvecMotif(
          'j0@mail.fr',
          MotifSuppressionSupport.MIGRATION
        )
      ).to.be.undefined()
    })

    it('retourne une population nulle pour une archive de migration sans population', async () => {
      // Given
      const jeuneDto = unJeuneDto({
        id: 'j1',
        idConseiller: secondConseillerDto.id,
        email: 'j1@mail.fr'
      })
      await ConseillerSqlModel.creer(secondConseillerDto)
      await JeuneSqlModel.creer(jeuneDto)
      await archiveJeuneSqlRepository.archiver(
        uneArchiveJeuneMetadonnees({
          idJeune: jeuneDto.id,
          motif: MotifSuppressionSupport.MIGRATION,
          email: jeuneDto.email!
        })
      )

      // When / Then
      expect(
        await archiveJeuneSqlRepository.trouverArchiveAvecMotif(
          jeuneDto.email!,
          MotifSuppressionSupport.MIGRATION
        )
      ).to.deep.equal({ idPopulation: null })
    })
  })

  describe('construireArchives et enregistrerArchives', () => {
    const autreJeuneDto = unJeuneDto({
      id: 'autre-jeune',
      email: 'autre@jeune.fr',
      idConseiller: secondConseillerDto.id
    })
    const rdvPartage = unRendezVousDto({
      id: '7d353fa0-804f-11ec-a8a3-0242ac120002',
      titre: 'partagé'
    })
    const rdvDuJeune = unRendezVousDto({
      id: '8e464fa0-804f-11ec-a8a3-0242ac120002',
      titre: 'du jeune'
    })

    beforeEach(async () => {
      await ConseillerSqlModel.upsert(secondConseillerDto)
      await JeuneSqlModel.upsert(jeuneDto)
      await JeuneSqlModel.upsert(autreJeuneDto)
      await ActionSqlModel.creer(
        uneActionDto({
          id: '9f575fa0-804f-11ec-a8a3-0242ac120002',
          idJeune: jeuneDto.id,
          contenu: 'action du jeune'
        })
      )
      await ActionSqlModel.creer(
        uneActionDto({
          id: 'a0686fa0-804f-11ec-a8a3-0242ac120002',
          idJeune: autreJeuneDto.id,
          contenu: "action de l'autre jeune"
        })
      )
      await RendezVousSqlModel.create(rdvPartage)
      await RendezVousSqlModel.create(rdvDuJeune)
      await RendezVousJeuneAssociationSqlModel.bulkCreate([
        { idRendezVous: rdvPartage.id, idJeune: jeuneDto.id },
        { idRendezVous: rdvPartage.id, idJeune: autreJeuneDto.id },
        { idRendezVous: rdvDuJeune.id, idJeune: jeuneDto.id }
      ])
    })

    it('rattache à chaque jeune ses seules données et ignore les jeunes déjà supprimés', async () => {
      // Given
      const metadonnees = [jeuneDto.id, autreJeuneDto.id, 'introuvable'].map(
        idJeune =>
          uneArchiveJeuneMetadonnees({
            idJeune,
            motif: MotifSuppressionSupport.MIGRATION
          })
      )

      // When
      const archives =
        await archiveJeuneSqlRepository.construireArchives(metadonnees)
      await archiveJeuneSqlRepository.enregistrerArchives(archives)

      // Then
      const archivesSql = await ArchiveJeuneSqlModel.findAll()
      expect(archivesSql.map(archive => archive.idJeune)).to.have.members([
        jeuneDto.id,
        autreJeuneDto.id
      ])
      const archiveDuJeune = archivesSql.find(
        archive => archive.idJeune === jeuneDto.id
      )!
      const archiveDeLAutreJeune = archivesSql.find(
        archive => archive.idJeune === autreJeuneDto.id
      )!
      expect(
        archiveDuJeune.donnees!.actions.map(action => action.contenu)
      ).to.deep.equal(['action du jeune'])
      expect(
        archiveDeLAutreJeune.donnees!.actions.map(action => action.contenu)
      ).to.deep.equal(["action de l'autre jeune"])
      expect(
        archiveDuJeune.donnees!.rendezVous.map(rdv => rdv.titre).sort()
      ).to.deep.equal(['du jeune', 'partagé'])
      expect(
        archiveDeLAutreJeune.donnees!.rendezVous.map(rdv => rdv.titre)
      ).to.deep.equal(['partagé'])
    })

    it("renseigne l'id d'authentification et l'id du conseiller du jeune", async () => {
      // Given
      await JeuneSqlModel.upsert({ ...jeuneDto, idAuthentification: 'sub-1' })

      // When
      const [archive] = await archiveJeuneSqlRepository.construireArchives([
        uneArchiveJeuneMetadonnees({ idJeune: jeuneDto.id })
      ])

      // Then
      expect(archive.idAuthentification).to.equal('sub-1')
      expect(archive.idConseiller).to.equal(secondConseillerDto.id)
    })

    it('ne lit pas le chat Firestore', async () => {
      // Given
      firebaseClient.getChatAArchiver.resetHistory()

      // When
      const [archive] = await archiveJeuneSqlRepository.construireArchives([
        uneArchiveJeuneMetadonnees({ idJeune: jeuneDto.id })
      ])

      // Then
      expect(firebaseClient.getChatAArchiver).not.to.have.been.called()
      expect(archive.donnees.messages).to.deep.equal([])
    })

    it('pose les étapes de nettoyage quand le nettoyage est différé', async () => {
      // Given
      const archives = await archiveJeuneSqlRepository.construireArchives([
        uneArchiveJeuneMetadonnees({
          idJeune: jeuneDto.id,
          nettoyageDiffere: true
        })
      ])

      // When
      await archiveJeuneSqlRepository.enregistrerArchives(archives)

      // Then
      const archiveSql = await ArchiveJeuneSqlModel.findOne({
        where: { idJeune: jeuneDto.id }
      })
      expect(archiveSql!.idAuthentification).to.equal(
        jeuneDto.idAuthentification
      )
      expect(archiveSql!.idConseiller).to.equal(secondConseillerDto.id)
      expect(archiveSql!.nettoyageIdp).to.equal('A_REVOQUER')
      expect(archiveSql!.nettoyageChat).to.equal('A_ARCHIVER')
    })

    it("ne pose pas d'étape IdP pour un jeune sans id d'authentification", async () => {
      // Given
      await database.sequelize.query(
        `UPDATE jeune SET id_authentification = NULL WHERE id = '${autreJeuneDto.id}'`
      )
      const archives = await archiveJeuneSqlRepository.construireArchives([
        uneArchiveJeuneMetadonnees({
          idJeune: autreJeuneDto.id,
          nettoyageDiffere: true
        })
      ])

      // When
      await archiveJeuneSqlRepository.enregistrerArchives(archives)

      // Then
      const archiveSql = await ArchiveJeuneSqlModel.findOne({
        where: { idJeune: autreJeuneDto.id }
      })
      expect(archiveSql!.idAuthentification).to.be.null()
      expect(archiveSql!.nettoyageIdp).to.be.null()
      expect(archiveSql!.nettoyageChat).to.equal('A_ARCHIVER')
    })

    it("ne pose aucune étape quand le nettoyage n'est pas différé", async () => {
      // Given
      const archives = await archiveJeuneSqlRepository.construireArchives([
        uneArchiveJeuneMetadonnees({ idJeune: jeuneDto.id })
      ])

      // When
      await archiveJeuneSqlRepository.enregistrerArchives(archives)

      // Then
      const archiveSql = await ArchiveJeuneSqlModel.findOne({
        where: { idJeune: jeuneDto.id }
      })
      expect(archiveSql!.nettoyageIdp).to.be.null()
      expect(archiveSql!.nettoyageChat).to.be.null()
    })
  })

  describe('nettoyage des archives', () => {
    const donnees: ArchiveJeune = {
      rendezVous: [],
      actions: [],
      favoris: {
        offresEmploi: [],
        offresImmersions: [],
        offresServiceCivique: []
      },
      recherches: [],
      dernierConseiller: { nom: 'Tavernier', prenom: 'Nils' },
      historiqueConseillers: [],
      messages: []
    }

    async function creerArchive(
      idJeune: string,
      etapes: {
        nettoyageIdp?: ArchiveJeune.EtapeNettoyageIdp | null
        nettoyageChat?: ArchiveJeune.EtapeNettoyageChat | null
        idPopulation?: string | null
        idConseiller?: string
        motif?: string
      }
    ): Promise<number> {
      const archive = await ArchiveJeuneSqlModel.create({
        idJeune,
        idConseiller: etapes.idConseiller ?? null,
        prenom: 'John',
        nom: 'Doe',
        motif: etapes.motif ?? MotifSuppressionSupport.MIGRATION,
        dateArchivage: new Date('2026-10-20T09:00:00Z'),
        idAuthentification: `sub-${idJeune}`,
        idPopulation: etapes.idPopulation ?? null,
        nettoyageIdp: etapes.nettoyageIdp ?? null,
        nettoyageChat: etapes.nettoyageChat ?? null,
        donnees
      })
      return archive.id
    }

    describe('idsArchivesANettoyer', () => {
      it('renvoie les archives dont une étape reste à faire, triées par id', async () => {
        // Given
        const idIdp = await creerArchive('j1', { nettoyageIdp: 'A_REVOQUER' })
        const idChat = await creerArchive('j2', {
          nettoyageChat: 'A_SUPPRIMER'
        })
        await creerArchive('j3', {})

        // When
        const ids = await archiveJeuneSqlRepository.idsArchivesANettoyer({
          taille: 10
        })

        // Then
        expect(ids).to.deep.equal([idIdp, idChat])
      })

      it('ne prend que les ids strictement supérieurs à apresId', async () => {
        // Given
        const id1 = await creerArchive('j1', { nettoyageChat: 'A_ARCHIVER' })
        const id2 = await creerArchive('j2', { nettoyageChat: 'A_ARCHIVER' })

        // When
        const ids = await archiveJeuneSqlRepository.idsArchivesANettoyer({
          taille: 10,
          apresId: id1
        })

        // Then
        expect(ids).to.deep.equal([id2])
      })

      it('se restreint à la population demandée', async () => {
        // Given
        const idDansLaPopulation = await creerArchive('j1', {
          nettoyageChat: 'A_ARCHIVER',
          idPopulation: 'pop-1'
        })
        await creerArchive('j2', {
          nettoyageChat: 'A_ARCHIVER',
          idPopulation: 'pop-2'
        })
        await creerArchive('j3', { nettoyageChat: 'A_ARCHIVER' })

        // When
        const ids = await archiveJeuneSqlRepository.idsArchivesANettoyer({
          taille: 10,
          idPopulation: 'pop-1'
        })

        // Then
        expect(ids).to.deep.equal([idDansLaPopulation])
      })

      it('respecte la taille', async () => {
        // Given
        const id1 = await creerArchive('j1', { nettoyageChat: 'A_ARCHIVER' })
        await creerArchive('j2', { nettoyageChat: 'A_ARCHIVER' })

        // When
        const ids = await archiveJeuneSqlRepository.idsArchivesANettoyer({
          taille: 1
        })

        // Then
        expect(ids).to.deep.equal([id1])
      })
    })

    describe('idsArchivesMigrationDuConseiller', () => {
      const idConseiller = 'conseiller-archive'
      const idPopulation = 'pop-migration'

      it('ne renvoie que les archives au motif Migration du conseiller pour la population, triées par id', async () => {
        // Given
        const id1 = await creerArchive('j1', { idConseiller, idPopulation })
        await creerArchive('j2', {
          idConseiller: 'autre-conseiller',
          idPopulation
        })
        await creerArchive('j3', {
          idConseiller,
          idPopulation,
          motif: 'Support'
        })
        await creerArchive('j4', {
          idConseiller,
          idPopulation: 'autre-population'
        })
        const id5 = await creerArchive('j5', { idConseiller, idPopulation })

        // When
        const ids =
          await archiveJeuneSqlRepository.idsArchivesMigrationDuConseiller({
            idConseiller,
            idPopulation,
            taille: 10
          })

        // Then
        expect(ids).to.deep.equal([id1, id5])
      })

      it('ne prend que les ids strictement supérieurs à apresId, dans la limite de la taille', async () => {
        // Given
        const id1 = await creerArchive('j1', { idConseiller, idPopulation })
        const id2 = await creerArchive('j2', { idConseiller, idPopulation })
        await creerArchive('j3', { idConseiller, idPopulation })

        // When
        const ids =
          await archiveJeuneSqlRepository.idsArchivesMigrationDuConseiller({
            idConseiller,
            idPopulation,
            taille: 1,
            apresId: id1
          })

        // Then
        expect(ids).to.deep.equal([id2])
      })
    })

    describe('recupererArchivesANettoyer', () => {
      it('renvoie les états de nettoyage, le sub et la population', async () => {
        // Given
        const id = await creerArchive('j1', {
          nettoyageIdp: 'A_REVOQUER',
          nettoyageChat: 'A_ARCHIVER',
          idPopulation: 'pop-1'
        })
        await creerArchive('j2', { nettoyageChat: 'A_ARCHIVER' })

        // When
        const archives =
          await archiveJeuneSqlRepository.recupererArchivesANettoyer([id])

        // Then
        expect(archives).to.deep.equal([
          {
            id,
            idJeune: 'j1',
            idAuthentification: 'sub-j1',
            idPopulation: 'pop-1',
            nettoyageIdp: 'A_REVOQUER',
            nettoyageChat: 'A_ARCHIVER'
          }
        ])
      })
    })

    describe('verserLesMessages', () => {
      it("verse les messages et passe le chat à supprimer sans toucher au reste de l'archive", async () => {
        // Given
        const id = await creerArchive('j1', {
          nettoyageIdp: 'A_REVOQUER',
          nettoyageChat: 'A_ARCHIVER'
        })
        const messages: ArchiveJeune.Message[] = [
          {
            contenu: 'Bonjour',
            date: '2026-10-01T09:00:00.000Z',
            envoyePar: 'jeune',
            type: 'MESSAGE'
          }
        ]

        // When
        await archiveJeuneSqlRepository.verserLesMessages(id, messages)

        // Then
        const archive = await ArchiveJeuneSqlModel.findByPk(id)
        expect(archive!.donnees).to.deep.equal({ ...donnees, messages })
        expect(archive!.nettoyageChat).to.equal('A_SUPPRIMER')
        expect(archive!.nettoyageIdp).to.equal('A_REVOQUER')
      })
    })

    describe('marquerIdpRevoque', () => {
      it("efface l'étape IdP sans toucher à celle du chat", async () => {
        // Given
        const id = await creerArchive('j1', {
          nettoyageIdp: 'A_REVOQUER',
          nettoyageChat: 'A_ARCHIVER'
        })

        // When
        await archiveJeuneSqlRepository.marquerIdpRevoque(id)

        // Then
        const archive = await ArchiveJeuneSqlModel.findByPk(id)
        expect(archive!.nettoyageIdp).to.be.null()
        expect(archive!.nettoyageChat).to.equal('A_ARCHIVER')
      })
    })

    describe('marquerChatSupprime', () => {
      it("efface l'étape chat sans toucher à celle de l'IdP", async () => {
        // Given
        const id = await creerArchive('j1', {
          nettoyageIdp: 'A_REVOQUER',
          nettoyageChat: 'A_SUPPRIMER'
        })

        // When
        await archiveJeuneSqlRepository.marquerChatSupprime(id)

        // Then
        const archive = await ArchiveJeuneSqlModel.findByPk(id)
        expect(archive!.nettoyageChat).to.be.null()
        expect(archive!.nettoyageIdp).to.equal('A_REVOQUER')
      })
    })

    describe('enregistrerArchives', () => {
      it('renvoie les ids des archives créées', async () => {
        // Given
        await ConseillerSqlModel.upsert(secondConseillerDto)
        await JeuneSqlModel.upsert(jeuneDto)
        const archives = await archiveJeuneSqlRepository.construireArchives([
          uneArchiveJeuneMetadonnees({ idJeune: jeuneDto.id })
        ])

        // When
        const ids =
          await archiveJeuneSqlRepository.enregistrerArchives(archives)

        // Then
        const archivesSql = await ArchiveJeuneSqlModel.findAll()
        expect(ids).to.deep.equal(archivesSql.map(({ id }) => id))
        expect(ids).to.have.length(1)
      })

      it('renvoie une liste vide sans archive', async () => {
        // When
        const ids = await archiveJeuneSqlRepository.enregistrerArchives([])

        // Then
        expect(ids).to.deep.equal([])
      })
    })
  })

  describe('enregistrerArchives dans une transaction', () => {
    it("s'annule avec la transaction de l'appelant", async () => {
      // Given
      await ConseillerSqlModel.upsert(secondConseillerDto)
      await JeuneSqlModel.upsert(jeuneDto)
      const archives = await archiveJeuneSqlRepository.construireArchives([
        uneArchiveJeuneMetadonnees({ idJeune: jeuneDto.id })
      ])
      const transactionService = new TransactionSqlService(database.sequelize)

      // When
      await transactionService.executer(async () => {
        await archiveJeuneSqlRepository.enregistrerArchives(archives)
        return failure(new MauvaiseCommandeError('annulation'))
      })

      // Then
      expect(await ArchiveJeuneSqlModel.count()).to.equal(0)
    })
  })

  describe('archiverSansDonnees', () => {
    beforeEach(async () => {
      await ConseillerSqlModel.upsert(secondConseillerDto)
      await JeuneSqlModel.upsert(jeuneDto)
    })

    it('crée une ligne dans archive_jeune sans données', async () => {
      // Given
      const metadonnees = uneArchiveJeuneMetadonnees({
        idJeune: jeuneDto.id,
        motif: MotifSuppression.CHANGEMENT_ACCOMPAGNEMENT,
        nomJeune: jeuneDto.nom,
        prenomJeune: jeuneDto.prenom,
        structure: jeuneDto.structure,
        dispositif: jeuneDto.dispositif!,
        email: jeuneDto.email!,
        dateCreation: new Date('2022-01-05T09:23:00Z'),
        datePremiereConnexion: new Date('2022-01-06T09:23:00Z'),
        dateFinAccompagnement: new Date('2022-07-01T09:23:00Z'),
        dateArchivage: new Date('2022-07-05T09:23:00Z')
      })

      // When
      const result =
        await archiveJeuneSqlRepository.archiverSansDonnees(metadonnees)

      // Then
      const archiveSql = await ArchiveJeuneSqlModel.findOne({
        where: { idJeune: jeuneDto.id }
      })
      expect(result).to.deep.equal(emptySuccess())
      expect(archiveSql).not.to.be.null()
      expect(archiveSql!.idJeune).to.equal(jeuneDto.id)
      expect(archiveSql!.motif).to.equal(
        MotifSuppression.CHANGEMENT_ACCOMPAGNEMENT
      )
      expect(archiveSql!.idStructureMilo).to.be.null()
      expect(archiveSql!.donnees).to.deep.equal({
        rendezVous: [],
        actions: [],
        favoris: {
          offresEmploi: [],
          offresImmersions: [],
          offresServiceCivique: []
        },
        recherches: [],
        dernierConseiller: { nom: '', prenom: '' },
        historiqueConseillers: [],
        messages: []
      })
    })

    it('archive idStructureMilo du jeune', async () => {
      // Given
      await StructureMiloSqlModel.create(
        uneStructureMiloDto({ id: idStructureMilo })
      )
      await JeuneSqlModel.upsert({ ...jeuneDto, idStructureMilo })
      const metadonnees = uneArchiveJeuneMetadonnees({
        idJeune: jeuneDto.id,
        motif: MotifSuppression.CHANGEMENT_ACCOMPAGNEMENT,
        nomJeune: jeuneDto.nom,
        prenomJeune: jeuneDto.prenom,
        structure: jeuneDto.structure,
        dispositif: jeuneDto.dispositif!,
        email: jeuneDto.email!,
        dateCreation: new Date('2022-01-05T09:23:00Z'),
        dateArchivage: new Date('2022-07-05T09:23:00Z')
      })

      // When
      await archiveJeuneSqlRepository.archiverSansDonnees(metadonnees)

      // Then
      const archiveSql = await ArchiveJeuneSqlModel.findOne({
        where: { idJeune: jeuneDto.id }
      })
      expect(archiveSql!.idStructureMilo).to.equal(idStructureMilo)
    })

    it("renseigne l'id d'authentification et l'id du conseiller", async () => {
      // When
      await archiveJeuneSqlRepository.archiverSansDonnees(
        uneArchiveJeuneMetadonnees({
          idJeune: jeuneDto.id,
          motif: MotifSuppression.CHANGEMENT_ACCOMPAGNEMENT
        })
      )

      // Then
      const archiveSql = await ArchiveJeuneSqlModel.findOne({
        where: { idJeune: jeuneDto.id }
      })
      expect(archiveSql!.idAuthentification).to.equal(
        jeuneDto.idAuthentification
      )
      expect(archiveSql!.idConseiller).to.equal(secondConseillerDto.id)
      expect(archiveSql!.nettoyageIdp).to.be.null()
      expect(archiveSql!.nettoyageChat).to.be.null()
    })
  })
})
