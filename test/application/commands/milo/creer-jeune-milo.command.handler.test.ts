import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { DateTime } from 'luxon'
import { SinonSandbox } from 'sinon'
import { ConseillerAuthorizer } from '../../../../src/application/authorizers/conseiller-authorizer'

import {
  CreerJeuneMiloCommand,
  CreerJeuneMiloCommandHandler
} from '../../../../src/application/commands/milo/creer-jeune-milo.command.handler'
import {
  DossierExisteDejaError,
  EmailDejaUtiliseError,
  EmailExisteDejaMiloError,
  JeuneSansConseillerARattacherError,
  ErreurHttp,
  MauvaiseCommandeError,
  NonTrouveError
} from '../../../../src/building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  isSuccess,
  Result,
  success
} from '../../../../src/building-blocks/types/result'
import { Authentification } from '../../../../src/domain/authentification'
import { Chat } from '../../../../src/domain/chat'
import { Conseiller } from '../../../../src/domain/milo/conseiller'
import { Jeune } from '../../../../src/domain/jeune/jeune'
import { JeuneMilo } from '../../../../src/domain/milo/jeune.milo'
import { DateService } from '../../../../src/utils/date-service'
import { IdService } from '../../../../src/utils/id-service'
import { unUtilisateurConseiller } from '../../../fixtures/authentification.fixture'
import { unConseiller } from '../../../fixtures/conseiller.fixture'
import { unJeune, unJeuneSansConseiller } from '../../../fixtures/jeune.fixture'
import { Evenement, EvenementService } from '../../../../src/domain/evenement'
import { createSandbox, expect, StubbedClass, stubClass } from '../../../utils'
import { unDossierMilo } from '../../../fixtures/milo.fixture'
import { OidcClient } from '../../../../src/infrastructure/clients/oidc-client.db'
import { TIMEZONE_PAR_DEFAUT } from 'src/domain/jeune/configuration-application'
import { Profil } from '../../../../src/domain/profil'
import { Transaction } from '../../../../src/building-blocks/transaction'

const idPartenaire = 'idDossier'

describe('CreerJeuneMiloCommandHandler', () => {
  let creerJeuneMiloCommandHandler: CreerJeuneMiloCommandHandler
  const conseiller = unConseiller()
  const idNouveauJeune = 'DFKAL'
  const date = DateTime.fromISO('2020-04-06T12:00:00.000Z')
  let miloRepository: StubbedType<JeuneMilo.Repository>
  let jeuneRepository: StubbedType<Jeune.Repository>
  let authentificationRepository: StubbedType<Authentification.Repository>
  let conseillerRepository: StubbedType<Conseiller.Repository>
  let chatRepository: StubbedType<Chat.Repository>
  let conseillerAuthorizer: StubbedClass<ConseillerAuthorizer>
  let oidcClient: StubbedClass<OidcClient>
  let evenementService: StubbedClass<EvenementService>
  let transactionService: StubbedType<Transaction.Service>
  const accessToken = 'accessToken'
  const idpToken = 'idpToken'

  beforeEach(async () => {
    const sandbox: SinonSandbox = createSandbox()
    miloRepository = stubInterface(sandbox)
    jeuneRepository = stubInterface(sandbox)
    authentificationRepository = stubInterface(sandbox)
    conseillerRepository = stubInterface(sandbox)
    chatRepository = stubInterface(sandbox)
    conseillerAuthorizer = stubClass(ConseillerAuthorizer)
    const dateService = stubClass(DateService)
    const idService = stubClass(IdService)
    idService.uuid.returns(idNouveauJeune)
    dateService.now.returns(date)
    conseillerRepository.get.withArgs('idConseiller').resolves(conseiller)
    miloRepository.getByIdDossier
      .withArgs(idPartenaire)
      .resolves(failure(new NonTrouveError('Dossier Milo', idPartenaire)))
    oidcClient = stubClass(OidcClient)
    oidcClient.exchangeToken.withArgs(accessToken).resolves(idpToken)
    evenementService = stubClass(EvenementService)
    transactionService = stubInterface(sandbox)
    transactionService.executer.callsFake((operation: () => Promise<Result>) =>
      operation()
    )
    creerJeuneMiloCommandHandler = new CreerJeuneMiloCommandHandler(
      conseillerAuthorizer,
      miloRepository,
      jeuneRepository,
      authentificationRepository,
      conseillerRepository,
      chatRepository,
      new Jeune.Factory(dateService, idService),
      oidcClient,
      evenementService,
      transactionService
    )
  })

  describe('handle', () => {
    describe('quand il existe déjà un jeune avec cet email', () => {
      it('renvoie une erreur avec le mail du conseiller si le jeune est MILO', async () => {
        // Given
        const command: CreerJeuneMiloCommand = {
          idPartenaire,
          nom: 'nom',
          prenom: 'prenom',
          email: 'email',
          idConseiller: 'idConseiller',
          dispositif: Profil.Dispositif.PACEA,
          peutVoirLeCompteurDesHeures: false,
          accessToken
        }
        jeuneRepository.getByEmail.withArgs(command.email).resolves(
          unJeune({
            structure: Profil.Structure.MILO,
            conseiller: unConseiller({ email: 'mail@conseiller.fr' })
          })
        )

        // When
        const result = await creerJeuneMiloCommandHandler.handle(command)

        // Then
        expect(result).to.deep.equal(
          failure(
            new EmailExisteDejaMiloError(command.email, 'mail@conseiller.fr')
          )
        )
      })
      it("renvoie une erreur sans le mail du conseiller si le jeune n'est pas MILO", async () => {
        // Given
        const command: CreerJeuneMiloCommand = {
          idPartenaire,
          nom: 'nom',
          prenom: 'prenom',
          email: 'email',
          idConseiller: 'idConseiller',
          dispositif: Profil.Dispositif.PACEA,
          peutVoirLeCompteurDesHeures: false,
          accessToken
        }
        jeuneRepository.getByEmail.withArgs(command.email).resolves(
          unJeune({
            structure: Profil.Structure.FRANCE_TRAVAIL,
            dispositif: Profil.Dispositif.AIJ
          })
        )

        // When
        const result = await creerJeuneMiloCommandHandler.handle(command)

        // Then
        expect(result).to.deep.equal(
          failure(new EmailExisteDejaMiloError(command.email))
        )
      })
    })
    describe('quand un jeune non accompagné existe avec cet email', () => {
      const utilisateurConseiller = unUtilisateurConseiller()
      const jeuneNonAccompagne = unJeuneSansConseiller({
        id: 'id-jeune-non-accompagne',
        firstName: 'Kenji',
        lastName: 'Girac',
        email: 'kenji@plop.io',
        structure: Profil.Structure.FRANCE_TRAVAIL,
        dispositif: Profil.Dispositif.DEMANDEUR_D_EMPLOI,
        idPartenaire: undefined,
        dateSignatureCGU: date,
        preferences: {
          partageFavoris: true,
          alertesOffres: false,
          messages: false,
          creationActionConseiller: false,
          rendezVousSessions: true,
          rappelActions: true,
          actualitesMilo: false
        }
      })
      const commandeRattachement = (
        dispositif: Profil.DispositifMilo,
        peutVoirLeCompteurDesHeures: boolean
      ): CreerJeuneMiloCommand => ({
        idPartenaire,
        nom: 'GIRAC',
        prenom: 'Kenji',
        email: 'kenji@plop.io',
        idConseiller: 'idConseiller',
        dispositif,
        peutVoirLeCompteurDesHeures,
        confirmerRattachement: true,
        accessToken
      })

      beforeEach(() => {
        jeuneRepository.getByEmail
          .withArgs('kenji@plop.io')
          .resolves(jeuneNonAccompagne)
        miloRepository.creerJeune.withArgs(idPartenaire).resolves(
          success({
            idAuthentification: 'sub-milo',
            existeDejaChezMilo: false
          })
        )
        miloRepository.getDossier.resolves(success(unDossierMilo()))
        authentificationRepository.remplacerIdAuthentificationJeune.resolves(
          true
        )
      })

      it('rattache le jeune existant à la Mission Locale en gardant son id', async () => {
        // When
        const result = await creerJeuneMiloCommandHandler.handle(
          commandeRattachement(Profil.Dispositif.CEJ, true),
          utilisateurConseiller
        )

        // Then
        const jeuneRattache: Jeune = {
          ...jeuneNonAccompagne,
          conseiller: {
            id: conseiller.id,
            lastName: conseiller.lastName,
            firstName: conseiller.firstName,
            email: conseiller.email
          },
          conseillerInitial: undefined,
          structure: Profil.Structure.MILO,
          dispositif: Profil.Dispositif.CEJ,
          idPartenaire,
          peutVoirLeComptageDesHeures: true,
          preferences: {
            ...jeuneNonAccompagne.preferences,
            messages: true,
            creationActionConseiller: true,
            actualitesMilo: true
          }
        }
        expect(jeuneRepository.save).to.have.been.calledOnceWithExactly(
          jeuneRattache
        )
        expect(
          authentificationRepository.remplacerIdAuthentificationJeune
        ).to.have.been.calledOnceWithExactly(
          'id-jeune-non-accompagne',
          'sub-milo'
        )
        expect(transactionService.executer).to.have.been.calledOnce()
        expect(authentificationRepository.updateJeune).not.to.have.been.called()
        expect(
          chatRepository.initializeChatIfNotExists
        ).to.have.been.calledWith('id-jeune-non-accompagne', conseiller.id)
        expect(miloRepository.save).to.have.been.calledOnceWith(jeuneRattache)
        expect(evenementService.creer).to.have.been.calledOnceWithExactly(
          Evenement.Code.COMPTE_RATTACHE_MILO,
          utilisateurConseiller
        )
        expect(result).to.deep.equal(
          success({
            id: 'id-jeune-non-accompagne',
            prenom: 'Kenji',
            nom: 'Girac'
          })
        )
      })

      it("demande une confirmation sans appeler i-milo ni rien modifier quand le rattachement n'est pas confirmé", async () => {
        // When
        const result = await creerJeuneMiloCommandHandler.handle(
          {
            ...commandeRattachement(Profil.Dispositif.CEJ, true),
            confirmerRattachement: undefined
          },
          utilisateurConseiller
        )

        // Then
        expect(result).to.deep.equal(
          failure(new JeuneSansConseillerARattacherError('Kenji', 'Girac'))
        )
        expect(oidcClient.exchangeToken).not.to.have.been.called()
        expect(miloRepository.creerJeune).not.to.have.been.called()
        expect(jeuneRepository.save).not.to.have.been.called()
        expect(
          authentificationRepository.remplacerIdAuthentificationJeune
        ).not.to.have.been.called()
        expect(
          chatRepository.initializeChatIfNotExists
        ).not.to.have.been.called()
        expect(evenementService.creer).not.to.have.been.called()
      })

      it("refuse sans révéler l'identité du compte quand ni le nom ni le prénom ne correspondent", async () => {
        // When
        const result = await creerJeuneMiloCommandHandler.handle(
          {
            ...commandeRattachement(Profil.Dispositif.CEJ, true),
            nom: 'Dupont',
            prenom: 'Marie'
          },
          utilisateurConseiller
        )

        // Then
        expect(result).to.deep.equal(failure(new EmailDejaUtiliseError()))
        expect(miloRepository.creerJeune).not.to.have.been.called()
        expect(jeuneRepository.save).not.to.have.been.called()
      })

      it('accepte le rattachement quand le nom et le prénom correspondent, sans tenir compte des accents, de la casse ni des espaces', async () => {
        // When
        const result = await creerJeuneMiloCommandHandler.handle(
          {
            ...commandeRattachement(Profil.Dispositif.CEJ, true),
            nom: ' girac ',
            prenom: '  KÉNJI '
          },
          utilisateurConseiller
        )

        // Then
        expect(isSuccess(result)).to.be.true()
      })

      it('refuse quand seul le prénom correspond', async () => {
        // When
        const result = await creerJeuneMiloCommandHandler.handle(
          {
            ...commandeRattachement(Profil.Dispositif.CEJ, true),
            nom: 'Martin'
          },
          utilisateurConseiller
        )

        // Then
        expect(result).to.deep.equal(failure(new EmailDejaUtiliseError()))
        expect(miloRepository.creerJeune).not.to.have.been.called()
      })

      it('refuse et ne trace rien quand le jeune vient d’être rattaché par une requête concurrente', async () => {
        // Given
        authentificationRepository.remplacerIdAuthentificationJeune.resolves(
          false
        )

        // When
        const result = await creerJeuneMiloCommandHandler.handle(
          commandeRattachement(Profil.Dispositif.CEJ, true),
          utilisateurConseiller
        )

        // Then
        expect(result).to.deep.equal(
          failure(
            new EmailExisteDejaMiloError('kenji@plop.io', conseiller.email)
          )
        )
        expect(
          chatRepository.initializeChatIfNotExists
        ).not.to.have.been.called()
        expect(evenementService.creer).not.to.have.been.called()
      })

      it("refuse le rattachement quand i-milo ne renvoie pas d'identifiant", async () => {
        // Given
        miloRepository.creerJeune
          .withArgs(idPartenaire)
          .resolves(success({ existeDejaChezMilo: false }))

        // When
        const result = await creerJeuneMiloCommandHandler.handle(
          commandeRattachement(Profil.Dispositif.CEJ, true),
          utilisateurConseiller
        )

        // Then
        expect(result).to.deep.equal(
          failure(
            new MauvaiseCommandeError(
              "Le compte Mission Locale du jeune n'a pas pu être identifié, veuillez contacter le support."
            )
          )
        )
        expect(jeuneRepository.save).not.to.have.been.called()
        expect(
          authentificationRepository.remplacerIdAuthentificationJeune
        ).not.to.have.been.called()
      })

      it("renvoie un succès même si l'enregistrement de l'événement échoue", async () => {
        // Given
        evenementService.creer.rejects(new Error('base indisponible'))

        // When
        const result = await creerJeuneMiloCommandHandler.handle(
          commandeRattachement(Profil.Dispositif.CEJ, true),
          utilisateurConseiller
        )

        // Then
        expect(isSuccess(result)).to.be.true()
      })

      it("n'affiche pas le compteur des heures en PACEA même si la case est cochée", async () => {
        // When
        await creerJeuneMiloCommandHandler.handle(
          commandeRattachement(Profil.Dispositif.PACEA, true),
          utilisateurConseiller
        )

        // Then
        const jeuneSauvegarde: Jeune = jeuneRepository.save.firstCall.args[0]
        expect(jeuneSauvegarde.dispositif).to.equal(Profil.Dispositif.PACEA)
        expect(jeuneSauvegarde.peutVoirLeComptageDesHeures).to.equal(false)
      })

      it("ne modifie pas le jeune quand l'appel i-milo échoue", async () => {
        // Given
        const echec = failure(new ErreurHttp('kenji@plop.io', 400))
        miloRepository.creerJeune.withArgs(idPartenaire).resolves(echec)

        // When
        const result = await creerJeuneMiloCommandHandler.handle(
          commandeRattachement(Profil.Dispositif.CEJ, true),
          utilisateurConseiller
        )

        // Then
        expect(result).to.deep.equal(echec)
        expect(jeuneRepository.save).not.to.have.been.called()
        expect(
          authentificationRepository.remplacerIdAuthentificationJeune
        ).not.to.have.been.called()
        expect(evenementService.creer).not.to.have.been.called()
      })

      it('refuse le rattachement quand le dossier i-milo est déjà rattaché', async () => {
        // Given
        const jeuneDuDossier = unJeune()
        miloRepository.getByIdDossier
          .withArgs(idPartenaire)
          .resolves(success(jeuneDuDossier))

        // When
        const result = await creerJeuneMiloCommandHandler.handle(
          commandeRattachement(Profil.Dispositif.CEJ, true),
          utilisateurConseiller
        )

        // Then
        expect(result).to.deep.equal(
          failure(
            new DossierExisteDejaError(
              idPartenaire,
              'kenji@plop.io',
              jeuneDuDossier.conseiller.email
            )
          )
        )
        expect(jeuneRepository.save).not.to.have.been.called()
      })
    })
    describe('quand il existe déjà un jeune avec cet id dossier', () => {
      it('renvoie une erreur', async () => {
        // Given
        const command: CreerJeuneMiloCommand = {
          idPartenaire,
          nom: 'nom',
          prenom: 'prenom',
          email: 'email@mail.fr',
          idConseiller: 'idConseiller',
          dispositif: Profil.Dispositif.PACEA,
          peutVoirLeCompteurDesHeures: false,
          accessToken
        }
        miloRepository.getByIdDossier.withArgs(command.idPartenaire).resolves(
          success(
            unJeune({
              conseiller: unConseiller({ email: 'mail@conseiller.com' })
            })
          )
        )

        // When
        const result = await creerJeuneMiloCommandHandler.handle(command)

        // Then
        expect(result).to.deep.equal(
          failure(
            new DossierExisteDejaError(
              command.idPartenaire,
              'email@mail.fr',
              'mail@conseiller.com'
            )
          )
        )
      })
    })
    describe("quand il n'existe pas dans Milo", () => {
      it('crée un jeune et initialise le chat si besoin', async () => {
        // Given
        const command: CreerJeuneMiloCommand = {
          idPartenaire,
          nom: 'nom',
          prenom: 'prenom',
          email: 'email',
          idConseiller: 'idConseiller',
          dispositif: Profil.Dispositif.PACEA,
          peutVoirLeCompteurDesHeures: false,
          accessToken
        }
        miloRepository.creerJeune
          .withArgs(command.idPartenaire)
          .resolves(success({ idAuthentification: 'mon-sub' }))
        const dossier = unDossierMilo()
        miloRepository.getDossier.resolves(success(dossier))

        // When
        const result = await creerJeuneMiloCommandHandler.handle(command)

        // Then
        const expectedJeune: Jeune = {
          id: 'DFKAL',
          firstName: 'prenom',
          lastName: 'nom',
          email: 'email',
          isActivated: false,
          creationDate: date,
          conseiller: {
            id: '1',
            lastName: 'Tavernier',
            firstName: 'Nils',
            email: 'nils.tavernier@passemploi.com'
          },
          structure: Profil.Structure.MILO,
          preferences: {
            partageFavoris: true,
            alertesOffres: true,
            messages: true,
            creationActionConseiller: true,
            rendezVousSessions: true,
            rappelActions: true,
            actualitesMilo: true
          },
          idPartenaire,
          configuration: {
            idJeune: 'DFKAL',
            fuseauHoraire: TIMEZONE_PAR_DEFAUT
          },
          dispositif: Profil.Dispositif.PACEA,
          peutVoirLeComptageDesHeures: false
        }
        expect(jeuneRepository.save).to.have.been.calledWithExactly(
          expectedJeune
        )
        expect(
          authentificationRepository.updateJeune
        ).to.have.been.calledWithExactly({
          id: idNouveauJeune,
          idAuthentification: 'mon-sub'
        })
        expect(
          chatRepository.initializeChatIfNotExists
        ).to.have.been.calledWith(idNouveauJeune, conseiller.id)
        expect(result).to.deep.equal(
          success({ id: 'DFKAL', prenom: 'prenom', nom: 'nom' })
        )
        expect(miloRepository.getDossier).to.have.been.calledOnceWith(
          idPartenaire
        )
        expect(await miloRepository.getDossier.firstCall.args[1]()).to.equal(
          idpToken
        )
        expect(miloRepository.save).to.have.been.calledOnceWithExactly(
          expectedJeune,
          dossier.codeStructure
        )
      })

      it("crée un jeune en dispositif Autre sans compteur des heures même si l'affichage est demandé", async () => {
        // Given
        const command: CreerJeuneMiloCommand = {
          idPartenaire,
          nom: 'nom',
          prenom: 'prenom',
          email: 'email',
          idConseiller: 'idConseiller',
          dispositif: Profil.Dispositif.AUTRE,
          peutVoirLeCompteurDesHeures: true,
          accessToken
        }
        miloRepository.creerJeune
          .withArgs(command.idPartenaire)
          .resolves(success({ idAuthentification: 'mon-sub' }))
        miloRepository.getDossier.resolves(success(unDossierMilo()))

        // When
        const result = await creerJeuneMiloCommandHandler.handle(command)

        // Then
        expect(jeuneRepository.save).to.have.been.calledOnce()
        const jeuneSauvegarde: Jeune = jeuneRepository.save.firstCall.args[0]
        expect(jeuneSauvegarde.structure).to.equal(Profil.Structure.MILO)
        expect(jeuneSauvegarde.dispositif).to.equal(Profil.Dispositif.AUTRE)
        expect(jeuneSauvegarde.peutVoirLeComptageDesHeures).to.equal(false)
        expect(result).to.deep.equal(
          success({ id: 'DFKAL', prenom: 'prenom', nom: 'nom' })
        )
      })

      it('crée un jeune et affiche le compteur de temps', async () => {
        // Given
        const command: CreerJeuneMiloCommand = {
          idPartenaire,
          nom: 'nom',
          prenom: 'prenom',
          email: 'email',
          idConseiller: 'idConseiller',
          dispositif: Profil.Dispositif.CEJ,
          peutVoirLeCompteurDesHeures: true,
          accessToken
        }
        miloRepository.creerJeune
          .withArgs(command.idPartenaire)
          .resolves(success({ idAuthentification: 'mon-sub' }))
        const dossier = unDossierMilo()
        miloRepository.getDossier.resolves(success(dossier))

        // When
        const result = await creerJeuneMiloCommandHandler.handle(command)

        // Then
        const expectedJeune: Jeune = {
          id: 'DFKAL',
          firstName: 'prenom',
          lastName: 'nom',
          email: 'email',
          isActivated: false,
          creationDate: date,
          conseiller: {
            id: '1',
            lastName: 'Tavernier',
            firstName: 'Nils',
            email: 'nils.tavernier@passemploi.com'
          },
          structure: Profil.Structure.MILO,
          preferences: {
            partageFavoris: true,
            alertesOffres: true,
            messages: true,
            creationActionConseiller: true,
            rendezVousSessions: true,
            rappelActions: true,
            actualitesMilo: true
          },
          idPartenaire,
          configuration: {
            idJeune: 'DFKAL',
            fuseauHoraire: TIMEZONE_PAR_DEFAUT
          },
          dispositif: Profil.Dispositif.CEJ,
          peutVoirLeComptageDesHeures: true
        }
        expect(jeuneRepository.save).to.have.been.calledWithExactly(
          expectedJeune
        )
        expect(
          authentificationRepository.updateJeune
        ).to.have.been.calledWithExactly({
          id: idNouveauJeune,
          idAuthentification: 'mon-sub'
        })
        expect(
          chatRepository.initializeChatIfNotExists
        ).to.have.been.calledWith(idNouveauJeune, conseiller.id)
        expect(result).to.deep.equal(
          success({ id: 'DFKAL', prenom: 'prenom', nom: 'nom' })
        )
        expect(miloRepository.getDossier).to.have.been.calledOnceWith(
          idPartenaire
        )
        expect(await miloRepository.getDossier.firstCall.args[1]()).to.equal(
          idpToken
        )
        expect(miloRepository.save).to.have.been.calledOnceWithExactly(
          expectedJeune,
          dossier.codeStructure
        )
      })
    })

    describe('quand il existe déjà chez Milo', () => {
      it("renvoie un succès quand il n'existe pas chez nous", async () => {
        // Given
        const command: CreerJeuneMiloCommand = {
          idPartenaire,
          nom: 'nom',
          prenom: 'prenom',
          email: 'email',
          idConseiller: 'idConseiller',
          dispositif: Profil.Dispositif.PACEA,
          peutVoirLeCompteurDesHeures: false,
          accessToken
        }
        miloRepository.creerJeune
          .withArgs(command.idPartenaire)
          .resolves(success({ idAuthentification: 'mon-sub' }))

        // When
        const result = await creerJeuneMiloCommandHandler.handle(command)

        // Then
        expect(isSuccess(result)).to.be.true()
      })
      it("renvoie une erreur quand il n'existe pas chez nous", async () => {
        // Given
        const command: CreerJeuneMiloCommand = {
          idPartenaire,
          nom: 'nom',
          prenom: 'prenom',
          email: 'email',
          idConseiller: 'idConseiller',
          dispositif: Profil.Dispositif.PACEA,
          peutVoirLeCompteurDesHeures: false,
          accessToken
        }
        const echec = failure(
          new MauvaiseCommandeError(
            'Utilisateur déjà créé, veuillez contacter le support.'
          )
        )
        miloRepository.creerJeune.resolves(echec)

        // When
        const result = await creerJeuneMiloCommandHandler.handle(command)

        // Then
        expect(result).to.deep.equal(echec)
      })
    })
    describe('quand Milo casse', () => {
      it('renvoie une erreur', async () => {
        // Given
        const command: CreerJeuneMiloCommand = {
          idPartenaire,
          nom: 'nom',
          prenom: 'prenom',
          email: 'email',
          idConseiller: 'idConseiller',
          dispositif: Profil.Dispositif.CEJ,
          peutVoirLeCompteurDesHeures: false,
          accessToken
        }
        const echec = failure(new ErreurHttp(command.email, 400))
        miloRepository.creerJeune.resolves(echec)

        // When
        const result = await creerJeuneMiloCommandHandler.handle(command)

        // Then
        expect(result).to.deep.equal(echec)
      })
    })
  })

  describe('authorize', () => {
    it('authorise un conseiller milo', async () => {
      // Given
      const command: CreerJeuneMiloCommand = {
        idPartenaire,
        nom: 'nom',
        prenom: 'prenom',
        email: 'email',
        idConseiller: 'idConseiller',
        dispositif: Profil.Dispositif.CEJ,
        peutVoirLeCompteurDesHeures: false,
        accessToken
      }

      const utilisateur = unUtilisateurConseiller()
      conseillerAuthorizer.autoriserLeConseiller.resolves(emptySuccess())

      // When
      await creerJeuneMiloCommandHandler.authorize(command, utilisateur)

      // Then

      expect(
        conseillerAuthorizer.autoriserLeConseiller
      ).to.have.been.calledWithExactly(command.idConseiller, utilisateur)
    })

    it('autorise le dispositif Autre pour le conseiller', async () => {
      // Given
      const command: CreerJeuneMiloCommand = {
        idPartenaire,
        nom: 'nom',
        prenom: 'prenom',
        email: 'email',
        idConseiller: 'idConseiller',
        dispositif: Profil.Dispositif.AUTRE,
        peutVoirLeCompteurDesHeures: false,
        accessToken
      }
      conseillerAuthorizer.autoriserLeConseiller.resolves(emptySuccess())

      // When
      const result = await creerJeuneMiloCommandHandler.authorize(
        command,
        unUtilisateurConseiller()
      )

      // Then
      expect(result).to.deep.equal(emptySuccess())
    })
  })
})
