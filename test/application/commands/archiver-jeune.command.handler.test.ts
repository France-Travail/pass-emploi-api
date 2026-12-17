import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { DateTime } from 'luxon'
import { createSandbox } from 'sinon'
import { ConseillerAuthorizer } from '../../../src/application/authorizers/conseiller-authorizer'
import {
  ArchiverJeuneCommand,
  ArchiverJeuneCommandHandler
} from '../../../src/application/commands/archiver-jeune.command.handler'
import { MauvaiseCommandeError } from '../../../src/building-blocks/types/domain-error'
import { ArchiveJeune } from '../../../src/domain/archive-jeune'
import { Authentification } from '../../../src/domain/authentification'
import { Chat } from '../../../src/domain/chat'
import { Evenement, EvenementService } from '../../../src/domain/evenement'
import { Jeune } from '../../../src/domain/jeune/jeune'
import { Mail } from '../../../src/domain/mail'
import { Conseiller } from '../../../src/domain/milo/conseiller'
import { PlanificateurService } from '../../../src/domain/planificateur'
import {
  CodeTypeRendezVous,
  RendezVous
} from '../../../src/domain/rendez-vous/rendez-vous'
import { DateService } from '../../../src/utils/date-service'
import { unUtilisateurConseiller } from '../../fixtures/authentification.fixture'
import { uneDatetime } from '../../fixtures/date.fixture'
import { unConseiller } from '../../fixtures/conseiller.fixture'
import { unJeune } from '../../fixtures/jeune.fixture'
import {
  unJeuneDuRendezVous,
  unRendezVous
} from '../../fixtures/rendez-vous.fixture'
import { StubbedClass, expect, stubClass } from '../../utils'
import {
  emptySuccess,
  failure
} from '../../../src/building-blocks/types/result'
import { Profil } from '../../../src/domain/profil'

describe('ArchiverJeuneCommandHandler', () => {
  let archiverJeuneCommandHandler: ArchiverJeuneCommandHandler
  let jeuneRepository: StubbedType<Jeune.Repository>
  let archivageJeuneRepository: StubbedType<ArchiveJeune.Repository>
  let chatRepository: StubbedType<Chat.Repository>
  let authentificationRepository: StubbedType<Authentification.Repository>
  let evenementService: StubbedClass<EvenementService>
  let conseillerAuthorizer: StubbedClass<ConseillerAuthorizer>
  let dateService: StubbedClass<DateService>
  let mailService: StubbedType<Mail.Service>
  let rendezVousRepository: StubbedType<RendezVous.Repository>
  let listeDeDiffusionService: StubbedClass<Conseiller.ListeDeDiffusion.Service>
  let planificateurService: StubbedClass<PlanificateurService>
  let conseillerRepository: StubbedType<Conseiller.Repository>

  const maintenant = new Date('2022-03-01T03:24:00Z')

  beforeEach(() => {
    const sandbox = createSandbox()
    jeuneRepository = stubInterface(sandbox)
    archivageJeuneRepository = stubInterface(sandbox)
    chatRepository = stubInterface(sandbox)
    chatRepository.supprimerChat.resolves()
    authentificationRepository = stubInterface(sandbox)
    evenementService = stubClass(EvenementService)
    conseillerAuthorizer = stubClass(ConseillerAuthorizer)
    dateService = stubClass(DateService)
    dateService.nowJs.returns(maintenant)
    dateService.now.returns(DateTime.fromJSDate(maintenant))
    mailService = stubInterface(sandbox)
    mailService.envoyerEmailJeuneArchive.resolves()
    rendezVousRepository = stubInterface(sandbox)
    rendezVousRepository.getAllAVenirDuJeune.resolves([])
    listeDeDiffusionService = stubClass(Conseiller.ListeDeDiffusion.Service)
    planificateurService = stubClass(PlanificateurService)
    planificateurService.supprimerRappelsParId.resolves()
    conseillerRepository = stubInterface(sandbox)
    mailService.envoyerMailRendezVous.resolves()
    archiverJeuneCommandHandler = new ArchiverJeuneCommandHandler(
      jeuneRepository,
      archivageJeuneRepository,
      chatRepository,
      authentificationRepository,
      evenementService,
      conseillerAuthorizer,
      dateService,
      mailService,
      rendezVousRepository,
      listeDeDiffusionService,
      planificateurService,
      conseillerRepository
    )
  })

  describe('authorize', () => {
    it('autorise un conseiller pour son jeune', () => {
      // Given
      const command: ArchiverJeuneCommand = {
        idJeune: 'idJeune',
        motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE
      }
      // When
      archiverJeuneCommandHandler.authorize(command, unUtilisateurConseiller())

      // Then
      expect(
        conseillerAuthorizer.autoriserConseillerPourSonJeune
      ).to.have.been.calledWithExactly('idJeune', unUtilisateurConseiller())
    })
  })

  describe('handle', () => {
    const jeune = unJeune()

    beforeEach(async () => {
      // Given
      archivageJeuneRepository.archiver.resolves(emptySuccess())
      jeuneRepository.get.withArgs('idJeune').resolves(jeune)
    })

    describe('quand l’archivage est correct', () => {
      const command: ArchiverJeuneCommand = {
        idJeune: 'idJeune',
        motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE,
        dateFinAccompagnement: uneDatetime(),
        commentaire: 'un commentaire'
      }

      beforeEach(async () => {
        // When
        await archiverJeuneCommandHandler.handle(command)
      })

      it('archive le jeune', () => {
        // Then
        const metadonneesArchive: ArchiveJeune.Metadonnees = {
          idJeune: command.idJeune,
          email: jeune.email,
          prenomJeune: jeune.firstName,
          nomJeune: jeune.lastName,
          structure: Profil.Structure.MILO,
          dispositif: Profil.Dispositif.CEJ,
          idPartenaire: jeune.idPartenaire,
          dateCreation: jeune.creationDate.toJSDate(),
          datePremiereConnexion: jeune.creationDate.plus({ day: 1 }).toJSDate(),
          dateDerniereConnexion: jeune.dateDerniereConnexion?.toJSDate(),
          dateFinAccompagnement: new Date('2020-04-06T12:00:00.000Z'),
          motif: command.motif,
          commentaire: command.commentaire,
          dateArchivage: maintenant
        }
        expect(
          archivageJeuneRepository.archiver
        ).to.have.been.calledWithExactly(metadonneesArchive)
      })

      it('supprime son compte keycloak', () => {
        expect(
          authentificationRepository.deleteUtilisateurIdp
        ).to.have.been.calledWithExactly('idJeune')
      })

      it('ne touche ni à ses rendez-vous ni aux listes de diffusion, supprimés avec lui', () => {
        expect(
          rendezVousRepository.getAllAVenirDuJeune
        ).not.to.have.been.called()
        expect(
          listeDeDiffusionService.enleverLesJeunesDuConseiller
        ).not.to.have.been.called()
      })

      it('supprime ses données en base', () => {
        expect(jeuneRepository.supprimer).to.have.been.calledWithExactly(
          'idJeune'
        )
      })

      it('supprime ses messages', () => {
        expect(chatRepository.supprimerChat).to.have.been.calledWithExactly(
          'idJeune'
        )
      })

      it('envoie un email au jeune', () => {
        expect(mailService.envoyerEmailJeuneArchive).to.have.been.calledWith(
          jeune,
          command.motif,
          command.commentaire
        )
      })
    })

    it("n'échoue pas quand l'envoi du mail échoue", async () => {
      // Given
      mailService.envoyerEmailJeuneArchive.rejects(new Error('Brevo en 500'))
      const rejetsNonGeres: unknown[] = []
      const surRejetNonGere = (raison: unknown): void => {
        rejetsNonGeres.push(raison)
      }
      process.on('unhandledRejection', surRejetNonGere)

      // When
      const result = await archiverJeuneCommandHandler.handle({
        idJeune: 'idJeune',
        motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE
      })
      await new Promise(resolve => setImmediate(resolve))
      process.off('unhandledRejection', surRejetNonGere)

      // Then
      expect(result).to.deep.equal(emptySuccess())
      expect(rejetsNonGeres).to.be.empty()
    })

    it("n'échoue pas quand la suppression du chat échoue", async () => {
      // Given
      chatRepository.supprimerChat.rejects(new Error('Firestore indisponible'))
      const rejetsNonGeres: unknown[] = []
      const surRejetNonGere = (raison: unknown): void => {
        rejetsNonGeres.push(raison)
      }
      process.on('unhandledRejection', surRejetNonGere)

      // When
      const result = await archiverJeuneCommandHandler.handle({
        idJeune: 'idJeune',
        motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE
      })
      await new Promise(resolve => setImmediate(resolve))
      process.off('unhandledRejection', surRejetNonGere)

      // Then
      expect(result).to.deep.equal(emptySuccess())
      expect(rejetsNonGeres).to.be.empty()
    })

    describe('contrôle la date de fin d’accompagnement', () => {
      it('doit être après la création du bénéficiaire', async () => {
        // When
        const result = await archiverJeuneCommandHandler.handle({
          idJeune: 'idJeune',
          motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE,
          dateFinAccompagnement: jeune.creationDate.minus({ day: 1 }),
          commentaire: 'un commentaire'
        })

        // Then
        expect(result).to.deep.equal(
          failure(
            new MauvaiseCommandeError(
              'Le date de fin d’accompagnement doit être postérieure à la date de création du bénéficiaire'
            )
          )
        )
      })

      it('ne doit pas être dans le futur', async () => {
        // When
        const result = await archiverJeuneCommandHandler.handle({
          idJeune: 'idJeune',
          motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE,
          dateFinAccompagnement: DateTime.fromJSDate(maintenant).plus({
            day: 1
          }),
          commentaire: 'un commentaire'
        })

        // Then
        expect(result).to.deep.equal(
          failure(
            new MauvaiseCommandeError(
              'Le date de fin d’accompagnement ne peut pas être dans le futur'
            )
          )
        )
      })
    })
  })

  describe('handle, jeune venu seul avant sa reprise par un conseiller', () => {
    const jeuneVenuSeul = unJeune({
      id: 'idJeune',
      structure: Profil.Structure.FRANCE_TRAVAIL,
      dispositif: Profil.Dispositif.CEJ,
      creeSansConseiller: true
    })
    const command: ArchiverJeuneCommand = {
      idJeune: 'idJeune',
      motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE,
      dateFinAccompagnement: uneDatetime()
    }

    const leJeune = unJeuneDuRendezVous({ id: 'idJeune' })
    const unAutreJeune = unJeuneDuRendezVous({ id: 'idAutreJeune' })
    const rendezVousIndividuel = unRendezVous({
      id: 'idRendezVousIndividuel',
      jeunes: [leJeune]
    })
    const rendezVousPartage = unRendezVous({
      id: 'idRendezVousPartage',
      jeunes: [leJeune, unAutreJeune]
    })
    const animationCollective = unRendezVous({
      id: 'idAnimationCollective',
      type: CodeTypeRendezVous.ATELIER,
      jeunes: [leJeune]
    })

    beforeEach(async () => {
      archivageJeuneRepository.archiver.resolves(emptySuccess())
      jeuneRepository.get.withArgs('idJeune').resolves(jeuneVenuSeul)
      rendezVousRepository.getAllAVenirDuJeune
        .withArgs('idJeune')
        .resolves([
          rendezVousIndividuel,
          rendezVousPartage,
          animationCollective
        ])

      // When
      await archiverJeuneCommandHandler.handle(command)
    })

    it('garde son compte et son utilisateur IdP', () => {
      expect(jeuneRepository.supprimer).not.to.have.been.called()
      expect(
        authentificationRepository.deleteUtilisateurIdp
      ).not.to.have.been.called()
    })

    it('le rend autonome : sans conseiller, en espace candidat', () => {
      expect(jeuneRepository.rendreAutonome).to.have.been.calledOnceWithExactly(
        Jeune.rendreAutonome(jeuneVenuSeul)
      )
    })

    it('archive les stats de fin d’accompagnement', () => {
      expect(archivageJeuneRepository.archiver).to.have.been.calledOnce()
      expect(archivageJeuneRepository.archiver.firstCall.args[0]).to.include({
        idJeune: 'idJeune',
        motif: command.motif,
        dispositif: Profil.Dispositif.CEJ
      })
    })

    it('supprime le chat avec l’ancien conseiller', () => {
      expect(chatRepository.supprimerChat).to.have.been.calledWithExactly(
        'idJeune'
      )
    })

    it("n'envoie pas le mail de suppression de compte", () => {
      expect(mailService.envoyerEmailJeuneArchive).not.to.have.been.called()
    })

    it("le retire des listes de diffusion de l'ancien conseiller", () => {
      expect(
        listeDeDiffusionService.enleverLesJeunesDuConseiller
      ).to.have.been.calledOnceWithExactly(jeuneVenuSeul.conseiller!.id, [
        'idJeune'
      ])
    })

    it('supprime ses rendez-vous individuels à venir et leurs rappels', () => {
      expect(rendezVousRepository.delete).to.have.been.calledOnceWithExactly(
        'idRendezVousIndividuel'
      )
      expect(
        planificateurService.supprimerRappelsParId
      ).to.have.been.calledOnceWithExactly('idRendezVousIndividuel')
    })

    it("ne prévient pas le conseiller d'une suppression sans invitation", () => {
      expect(mailService.envoyerMailRendezVous).not.to.have.been.called()
    })

    it('le désinscrit des rendez-vous à venir partagés et des animations collectives', () => {
      expect(rendezVousRepository.save).to.have.been.calledTwice()
      expect(rendezVousRepository.save).to.have.been.calledWithExactly(
        RendezVous.sansLeJeune(rendezVousPartage, 'idJeune')
      )
      expect(rendezVousRepository.save).to.have.been.calledWithExactly(
        RendezVous.sansLeJeune(animationCollective, 'idJeune')
      )
    })
  })

  describe('handle, jeune venu seul avec un rendez-vous individuel à venir avec invitation', () => {
    const jeuneVenuSeul = unJeune({
      id: 'idJeune',
      structure: Profil.Structure.FRANCE_TRAVAIL,
      dispositif: Profil.Dispositif.CEJ,
      creeSansConseiller: true
    })
    const rendezVousAvecInvitation = unRendezVous({
      id: 'idRendezVous',
      jeunes: [unJeuneDuRendezVous({ id: 'idJeune' })],
      invitation: true,
      createur: { id: 'idCreateur', nom: 'Tavernier', prenom: 'Nils' }
    })
    const createur = unConseiller({ id: 'idCreateur' })

    beforeEach(() => {
      archivageJeuneRepository.archiver.resolves(emptySuccess())
      jeuneRepository.get.withArgs('idJeune').resolves(jeuneVenuSeul)
      rendezVousRepository.getAllAVenirDuJeune
        .withArgs('idJeune')
        .resolves([rendezVousAvecInvitation])
      rendezVousRepository.getAndIncrementRendezVousIcsSequence
        .withArgs('idRendezVous')
        .resolves(3)
    })

    it("envoie au conseiller créateur le mail d'annulation du rendez-vous", async () => {
      // Given
      conseillerRepository.get.withArgs('idCreateur').resolves(createur)

      // When
      await archiverJeuneCommandHandler.handle({
        idJeune: 'idJeune',
        motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE
      })

      // Then
      expect(
        mailService.envoyerMailRendezVous
      ).to.have.been.calledOnceWithExactly(
        createur,
        rendezVousAvecInvitation,
        RendezVous.Operation.SUPPRESSION,
        3
      )
    })

    it("supprime le rendez-vous même si le créateur n'existe plus", async () => {
      // Given
      conseillerRepository.get.withArgs('idCreateur').resolves(undefined)

      // When
      const result = await archiverJeuneCommandHandler.handle({
        idJeune: 'idJeune',
        motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE
      })

      // Then
      expect(result).to.deep.equal(emptySuccess())
      expect(rendezVousRepository.delete).to.have.been.calledOnceWithExactly(
        'idRendezVous'
      )
      expect(mailService.envoyerMailRendezVous).not.to.have.been.called()
    })

    it("n'échoue pas quand l'envoi du mail échoue", async () => {
      // Given
      conseillerRepository.get.withArgs('idCreateur').resolves(createur)
      mailService.envoyerMailRendezVous.rejects(new Error('Brevo en 500'))

      // When
      const result = await archiverJeuneCommandHandler.handle({
        idJeune: 'idJeune',
        motif: ArchiveJeune.MotifSuppression.CONTRAT_ARRIVE_A_ECHEANCE
      })

      // Then
      expect(result).to.deep.equal(emptySuccess())
    })
  })

  describe('monitor', () => {
    it('autorise un conseiller pour son jeune', () => {
      // When
      archiverJeuneCommandHandler.monitor(unUtilisateurConseiller())

      // Then
      expect(evenementService.creer).to.have.been.calledWithExactly(
        Evenement.Code.COMPTE_ARCHIVE,
        unUtilisateurConseiller()
      )
    })
  })
})
