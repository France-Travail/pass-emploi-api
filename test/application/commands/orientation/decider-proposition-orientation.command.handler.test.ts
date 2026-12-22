import { ConfigService } from '@nestjs/config'
import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { DateTime } from 'luxon'
import { JeuneAuthorizer } from '../../../../src/application/authorizers/jeune-authorizer'
import { JeuneInviteAuthorizer } from '../../../../src/application/authorizers/jeune-invite-authorizer'
import {
  DeciderPropositionOrientationCommand,
  DeciderPropositionOrientationCommandHandler
} from '../../../../src/application/commands/orientation/decider-proposition-orientation.command.handler'
import {
  DroitsInsuffisants,
  NonTrouveError
} from '../../../../src/building-blocks/types/domain-error'
import {
  emptySuccess,
  failure
} from '../../../../src/building-blocks/types/result'
import { Exploration } from '../../../../src/domain/orientation/exploration'
import { TOUT_PROFIL } from '../../../../src/domain/profil'
import { DateService } from '../../../../src/utils/date-service'
import { unUtilisateurJeune } from '../../../fixtures/authentification.fixture'
import { unProfilInvite, unProfilMilo } from '../../../fixtures/profil.fixture'
import { createSandbox, expect, StubbedClass, stubClass } from '../../../utils'
import { testConfig } from '../../../utils/module-for-testing'

describe('DeciderPropositionOrientationCommandHandler', () => {
  let jeuneAuthorizer: StubbedClass<JeuneAuthorizer>
  let jeuneInviteAuthorizer: StubbedClass<JeuneInviteAuthorizer>
  let explorationRepository: StubbedType<Exploration.Repository>
  let dateService: StubbedClass<DateService>
  let handler: DeciderPropositionOrientationCommandHandler

  const maintenant = DateTime.fromISO('2026-12-22T10:00:00Z')
  const invite = unUtilisateurJeune({
    id: 'invite-1',
    profil: unProfilInvite()
  })
  const command: DeciderPropositionOrientationCommand = {
    idJeune: 'invite-1',
    idExploration: 'exploration-1',
    idProposition: 'proposition-1',
    decision: Exploration.Decision.AIME
  }
  const proposition: Exploration.Proposition = {
    id: 'proposition-1',
    ordre: 1,
    codeRome: 'D1102',
    dateMajFiche: maintenant.minus({ days: 1 }),
    raisons: ['27']
  }
  const exploration: Exploration = {
    id: 'exploration-1',
    idJeune: 'invite-1',
    profil: unProfilInvite(),
    versionAlgo: 'v0',
    graine: 42,
    nbCandidates: 1,
    entrees: { codesCentreInteret: ['27', '14', '17'] },
    dateCreation: maintenant.minus({ minutes: 5 }),
    propositions: [proposition]
  }

  function construireHandler(
    configService: ConfigService
  ): DeciderPropositionOrientationCommandHandler {
    return new DeciderPropositionOrientationCommandHandler(
      jeuneAuthorizer,
      jeuneInviteAuthorizer,
      explorationRepository,
      dateService,
      configService
    )
  }

  beforeEach(() => {
    jeuneAuthorizer = stubClass(JeuneAuthorizer)
    jeuneInviteAuthorizer = stubClass(JeuneInviteAuthorizer)
    explorationRepository = stubInterface(createSandbox())
    dateService = stubClass(DateService)
    dateService.now.returns(maintenant)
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
    it("enregistre la décision sur la proposition de l'exploration du jeune", async () => {
      // Given
      explorationRepository.recupererDuJeune
        .withArgs('exploration-1', 'invite-1')
        .resolves(exploration)

      // When
      const result = await handler.handle(command)

      // Then
      expect(result).to.deep.equal(emptySuccess())
      expect(
        explorationRepository.sauvegarderDecision
      ).to.have.been.calledOnceWithExactly({
        ...proposition,
        decision: Exploration.Decision.AIME,
        dateDecision: maintenant
      })
    })

    it("renvoie non trouvé quand l'exploration n'appartient pas au jeune", async () => {
      // Given
      explorationRepository.recupererDuJeune.resolves(undefined)

      // When
      const result = await handler.handle(command)

      // Then
      expect(result).to.deep.equal(
        failure(new NonTrouveError('Exploration', 'exploration-1'))
      )
      expect(
        explorationRepository.sauvegarderDecision
      ).not.to.have.been.called()
    })

    it("renvoie non trouvé quand la proposition n'appartient pas à l'exploration", async () => {
      // Given
      explorationRepository.recupererDuJeune.resolves(exploration)

      // When
      const result = await handler.handle({
        ...command,
        idProposition: 'autre-proposition'
      })

      // Then
      expect(result).to.deep.equal(
        failure(new NonTrouveError('Proposition', 'autre-proposition'))
      )
      expect(
        explorationRepository.sauvegarderDecision
      ).not.to.have.been.called()
    })
  })
})
