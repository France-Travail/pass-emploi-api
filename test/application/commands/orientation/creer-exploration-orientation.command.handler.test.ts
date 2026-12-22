import { ConfigService } from '@nestjs/config'
import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { DateTime } from 'luxon'
import { JeuneAuthorizer } from '../../../../src/application/authorizers/jeune-authorizer'
import { JeuneInviteAuthorizer } from '../../../../src/application/authorizers/jeune-invite-authorizer'
import {
  CreerExplorationOrientationCommand,
  CreerExplorationOrientationCommandHandler
} from '../../../../src/application/commands/orientation/creer-exploration-orientation.command.handler'
import { Transaction } from '../../../../src/building-blocks/transaction'
import {
  DroitsInsuffisants,
  MauvaiseCommandeError
} from '../../../../src/building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  Result,
  success
} from '../../../../src/building-blocks/types/result'
import { Evenement, EvenementService } from '../../../../src/domain/evenement'
import { Exploration } from '../../../../src/domain/orientation/exploration'
import { ReferentielRome } from '../../../../src/domain/orientation/referentiel-rome'
import { TOUT_PROFIL } from '../../../../src/domain/profil'
import { unUtilisateurJeune } from '../../../fixtures/authentification.fixture'
import { unProfilInvite, unProfilMilo } from '../../../fixtures/profil.fixture'
import { createSandbox, expect, StubbedClass, stubClass } from '../../../utils'
import { testConfig } from '../../../utils/module-for-testing'

describe('CreerExplorationOrientationCommandHandler', () => {
  let jeuneAuthorizer: StubbedClass<JeuneAuthorizer>
  let jeuneInviteAuthorizer: StubbedClass<JeuneInviteAuthorizer>
  let referentielRomeRepository: StubbedType<ReferentielRome.Repository>
  let explorationRepository: StubbedType<Exploration.Repository>
  let explorationFactory: StubbedClass<Exploration.Factory>
  let evenementService: StubbedClass<EvenementService>
  let transactionService: StubbedType<Transaction.Service>
  let handler: CreerExplorationOrientationCommandHandler

  const maintenant = DateTime.fromISO('2026-12-22T10:00:00Z')
  const invite = unUtilisateurJeune({
    id: 'invite-1',
    profil: unProfilInvite()
  })
  const command: CreerExplorationOrientationCommand = {
    idJeune: 'invite-1',
    codesCentreInteret: ['27', '14', '17']
  }
  const fichesCandidates: ReferentielRome.FicheCandidate[] = [
    { codeRome: 'D1102', dateMaj: maintenant, codesCentreInteret: ['27'] }
  ]
  const exploration: Exploration = {
    id: 'exploration-1',
    idJeune: 'invite-1',
    profil: unProfilInvite(),
    versionAlgo: 'v0',
    graine: 42,
    nbCandidates: 1,
    entrees: { codesCentreInteret: ['27', '14', '17'] },
    dateCreation: maintenant,
    propositions: [
      {
        id: 'proposition-1',
        ordre: 1,
        codeRome: 'D1102',
        dateMajFiche: maintenant,
        raisons: ['27']
      }
    ]
  }

  function construireHandler(
    configService: ConfigService
  ): CreerExplorationOrientationCommandHandler {
    return new CreerExplorationOrientationCommandHandler(
      jeuneAuthorizer,
      jeuneInviteAuthorizer,
      referentielRomeRepository,
      explorationRepository,
      explorationFactory,
      evenementService,
      configService,
      transactionService
    )
  }

  beforeEach(() => {
    const sandbox = createSandbox()
    jeuneAuthorizer = stubClass(JeuneAuthorizer)
    jeuneInviteAuthorizer = stubClass(JeuneInviteAuthorizer)
    referentielRomeRepository = stubInterface(sandbox)
    explorationRepository = stubInterface(sandbox)
    explorationFactory = stubClass(Exploration.Factory)
    evenementService = stubClass(EvenementService)
    transactionService = stubInterface(sandbox)
    transactionService.executer.callsFake((operation: () => Promise<Result>) =>
      operation()
    )
    referentielRomeRepository.trouverFichesActivesLiees.resolves(
      fichesCandidates
    )
    referentielRomeRepository.recupererFiches.resolves([
      {
        codeRome: 'D1102',
        libelle: 'Boulanger / Boulangère',
        definition: 'Le Boulanger…\nPrépare et réalise…',
        accesEmploi: 'Cet emploi est accessible avec un CAP',
        contextesTravail: [
          { categorie: 'HORAIRE_ET_DUREE_TRAVAIL', libelle: 'Travail de nuit' }
        ]
      }
    ])
    explorationFactory.creer.returns(exploration)
    handler = construireHandler(testConfig())
  })

  it('est ouvert à tous les profils, invité compris', () => {
    expect(handler.profilsAutorises).to.equal(TOUT_PROFIL)
  })

  describe('authorize', () => {
    it('refuse quand le mode app jeune est désactivé', async () => {
      // Given
      const handlerDesactive = construireHandler(
        new ConfigService({ appJeuneActif: false })
      )

      // When
      const result = await handlerDesactive.authorize(command, invite)

      // Then
      expect(result).to.deep.equal(failure(new DroitsInsuffisants()))
      expect(jeuneInviteAuthorizer.autoriserLInvite).not.to.have.been.called()
    })

    it("délègue à l'autorisation invité pour un invité", async () => {
      // Given
      jeuneInviteAuthorizer.autoriserLInvite
        .withArgs('invite-1', invite)
        .resolves(emptySuccess())

      // When
      const result = await handler.authorize(command, invite)

      // Then
      expect(result).to.deep.equal(emptySuccess())
      expect(jeuneAuthorizer.autoriserLeJeune).not.to.have.been.called()
    })

    it("délègue à l'autorisation jeune pour un bénéficiaire", async () => {
      // Given
      const jeune = unUtilisateurJeune({ profil: unProfilMilo() })
      jeuneAuthorizer.autoriserLeJeune
        .withArgs(command.idJeune, jeune)
        .resolves(emptySuccess())

      // When
      const result = await handler.authorize(command, jeune)

      // Then
      expect(result).to.deep.equal(emptySuccess())
      expect(jeuneInviteAuthorizer.autoriserLInvite).not.to.have.been.called()
    })
  })

  describe('handle', () => {
    it('tire les propositions dans le vivier, les enregistre et renvoie leur contenu complet', async () => {
      // When
      const result = await handler.handle(command, invite)

      // Then
      expect(
        referentielRomeRepository.trouverFichesActivesLiees
      ).to.have.been.calledOnceWithExactly(['27', '14', '17'])
      expect(explorationFactory.creer).to.have.been.calledOnceWithExactly(
        'invite-1',
        invite.profil,
        { codesCentreInteret: ['27', '14', '17'] },
        fichesCandidates
      )
      expect(explorationRepository.save).to.have.been.calledOnceWithExactly(
        exploration
      )
      expect(transactionService.executer).to.have.been.calledOnce()
      expect(
        referentielRomeRepository.recupererFiches
      ).to.have.been.calledOnceWithExactly(['D1102'])
      expect(result).to.deep.equal(
        success({
          id: 'exploration-1',
          propositions: [
            {
              id: 'proposition-1',
              ordre: 1,
              codeRome: 'D1102',
              libelle: 'Boulanger / Boulangère',
              definition: 'Le Boulanger…\nPrépare et réalise…',
              accesEmploi: 'Cet emploi est accessible avec un CAP',
              contextesTravail: [
                {
                  categorie: 'HORAIRE_ET_DUREE_TRAVAIL',
                  libelle: 'Travail de nuit'
                }
              ],
              raisons: [{ codeCentreInteret: '27', libelle: 'Cuisiner' }],
              lienMetierScope:
                'https://candidat.francetravail.fr/metierscope/fiche-metier/D1102'
            }
          ]
        })
      )
    })

    it('refuse des entrées invalides sans interroger la base', async () => {
      // When
      const result = await handler.handle(
        { ...command, codesCentreInteret: ['27', '14'] },
        invite
      )

      // Then
      expect(result).to.deep.equal(
        failure(
          new MauvaiseCommandeError("Il faut au moins 3 centres d'intérêt")
        )
      )
      expect(
        referentielRomeRepository.trouverFichesActivesLiees
      ).not.to.have.been.called()
      expect(explorationRepository.save).not.to.have.been.called()
    })
  })

  describe('monitor', () => {
    it("émet l'événement ORIENTATION_EXPLORATION_CREEE", async () => {
      // When
      await handler.monitor(invite)

      // Then
      expect(evenementService.creer).to.have.been.calledOnceWithExactly(
        Evenement.Code.ORIENTATION_EXPLORATION_CREEE,
        invite
      )
    })
  })
})
