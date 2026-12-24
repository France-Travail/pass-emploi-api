import { ConfigService } from '@nestjs/config'
import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { JeuneAuthorizer } from '../../../../src/application/authorizers/jeune-authorizer'
import { JeuneInviteAuthorizer } from '../../../../src/application/authorizers/jeune-invite-authorizer'
import {
  RetirerMetierFavoriOrientationCommand,
  RetirerMetierFavoriOrientationCommandHandler
} from '../../../../src/application/commands/orientation/retirer-metier-favori-orientation.command.handler'
import { DroitsInsuffisants } from '../../../../src/building-blocks/types/domain-error'
import {
  emptySuccess,
  failure
} from '../../../../src/building-blocks/types/result'
import { MetierFavori } from '../../../../src/domain/orientation/metier-favori'
import { TOUT_PROFIL } from '../../../../src/domain/profil'
import { unUtilisateurJeune } from '../../../fixtures/authentification.fixture'
import { unProfilInvite, unProfilMilo } from '../../../fixtures/profil.fixture'
import { createSandbox, expect, StubbedClass, stubClass } from '../../../utils'
import { testConfig } from '../../../utils/module-for-testing'

describe('RetirerMetierFavoriOrientationCommandHandler', () => {
  let jeuneAuthorizer: StubbedClass<JeuneAuthorizer>
  let jeuneInviteAuthorizer: StubbedClass<JeuneInviteAuthorizer>
  let metierFavoriRepository: StubbedType<MetierFavori.Repository>
  let handler: RetirerMetierFavoriOrientationCommandHandler

  const invite = unUtilisateurJeune({
    id: 'invite-1',
    profil: unProfilInvite()
  })
  const command: RetirerMetierFavoriOrientationCommand = {
    idJeune: 'invite-1',
    codeRome: 'D1102'
  }

  function construireHandler(
    configService: ConfigService
  ): RetirerMetierFavoriOrientationCommandHandler {
    return new RetirerMetierFavoriOrientationCommandHandler(
      jeuneAuthorizer,
      jeuneInviteAuthorizer,
      metierFavoriRepository,
      configService
    )
  }

  beforeEach(() => {
    jeuneAuthorizer = stubClass(JeuneAuthorizer)
    jeuneInviteAuthorizer = stubClass(JeuneInviteAuthorizer)
    metierFavoriRepository = stubInterface(createSandbox())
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

    it("autorise l'invité sur son propre identifiant", async () => {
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

    it("refuse l'invité sur l'identifiant d'un autre", async () => {
      // Given
      jeuneInviteAuthorizer.autoriserLInvite
        .withArgs('autre-invite', invite)
        .resolves(failure(new DroitsInsuffisants()))

      // When
      const result = await handler.authorize(
        { ...command, idJeune: 'autre-invite' },
        invite
      )

      // Then
      expect(result).to.deep.equal(failure(new DroitsInsuffisants()))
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
    it('retire le métier des favoris du jeune', async () => {
      // When
      const result = await handler.handle(command)

      // Then
      expect(result).to.deep.equal(emptySuccess())
      expect(metierFavoriRepository.retirer).to.have.been.calledOnceWithExactly(
        'invite-1',
        'D1102'
      )
    })
  })
})
