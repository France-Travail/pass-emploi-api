import { ConfigService } from '@nestjs/config'
import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { DateTime } from 'luxon'
import { JeuneAuthorizer } from '../../../src/application/authorizers/jeune-authorizer'
import { JeuneInviteAuthorizer } from '../../../src/application/authorizers/jeune-invite-authorizer'
import {
  GetMetiersFavorisOrientationQuery,
  GetMetiersFavorisOrientationQueryHandler
} from '../../../src/application/queries/get-metiers-favoris-orientation.query.handler'
import { DroitsInsuffisants } from '../../../src/building-blocks/types/domain-error'
import {
  emptySuccess,
  failure
} from '../../../src/building-blocks/types/result'
import { Exploration } from '../../../src/domain/orientation/exploration'
import { MetierFavori } from '../../../src/domain/orientation/metier-favori'
import { ReferentielRome } from '../../../src/domain/orientation/referentiel-rome'
import { TOUT_PROFIL } from '../../../src/domain/profil'
import { unUtilisateurJeune } from '../../fixtures/authentification.fixture'
import { unProfilInvite, unProfilMilo } from '../../fixtures/profil.fixture'
import { createSandbox, expect, StubbedClass, stubClass } from '../../utils'
import { testConfig } from '../../utils/module-for-testing'

describe('GetMetiersFavorisOrientationQueryHandler', () => {
  let jeuneAuthorizer: StubbedClass<JeuneAuthorizer>
  let jeuneInviteAuthorizer: StubbedClass<JeuneInviteAuthorizer>
  let metierFavoriRepository: StubbedType<MetierFavori.Repository>
  let referentielRomeRepository: StubbedType<ReferentielRome.Repository>
  let handler: GetMetiersFavorisOrientationQueryHandler

  const maintenant = DateTime.fromISO('2026-12-22T10:00:00Z')
  const invite = unUtilisateurJeune({
    id: 'invite-1',
    profil: unProfilInvite()
  })
  const query: GetMetiersFavorisOrientationQuery = { idJeune: 'invite-1' }

  function uneProposition(
    ordre: number,
    codeRome: string,
    raisons: string[]
  ): Exploration.Proposition {
    return {
      id: `proposition-${ordre}`,
      ordre,
      codeRome,
      dateMajFiche: maintenant,
      raisons,
      decision: Exploration.Decision.AIME,
      dateDecision: maintenant,
      dateFavori: maintenant
    }
  }

  function uneFiche(
    codeRome: string,
    libelle: string
  ): ReferentielRome.FicheMetier {
    return {
      codeRome,
      libelle,
      definition: null,
      accesEmploi: null,
      contextesTravail: []
    }
  }

  function construireHandler(
    configService: ConfigService
  ): GetMetiersFavorisOrientationQueryHandler {
    return new GetMetiersFavorisOrientationQueryHandler(
      jeuneAuthorizer,
      jeuneInviteAuthorizer,
      metierFavoriRepository,
      referentielRomeRepository,
      configService
    )
  }

  beforeEach(() => {
    const sandbox = createSandbox()
    jeuneAuthorizer = stubClass(JeuneAuthorizer)
    jeuneInviteAuthorizer = stubClass(JeuneInviteAuthorizer)
    metierFavoriRepository = stubInterface(sandbox)
    referentielRomeRepository = stubInterface(sandbox)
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
      const result = await handlerDesactive.authorize(query, invite)

      // Then
      expect(result).to.deep.equal(failure(new DroitsInsuffisants()))
    })

    it("autorise l'invité sur son propre identifiant", async () => {
      // Given
      jeuneInviteAuthorizer.autoriserLInvite
        .withArgs('invite-1', invite)
        .resolves(emptySuccess())

      // When
      const result = await handler.authorize(query, invite)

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
        { idJeune: 'autre-invite' },
        invite
      )

      // Then
      expect(result).to.deep.equal(failure(new DroitsInsuffisants()))
    })

    it("délègue à l'autorisation jeune pour un bénéficiaire", async () => {
      // Given
      const jeune = unUtilisateurJeune({ profil: unProfilMilo() })
      jeuneAuthorizer.autoriserLeJeune
        .withArgs(query.idJeune, jeune)
        .resolves(emptySuccess())

      // When
      const result = await handler.authorize(query, jeune)

      // Then
      expect(result).to.deep.equal(emptySuccess())
      expect(jeuneInviteAuthorizer.autoriserLInvite).not.to.have.been.called()
    })
  })

  describe('handle', () => {
    it("renvoie les favoris avec leur fiche, dans l'ordre du repository", async () => {
      // Given
      metierFavoriRepository.recupererDuJeune
        .withArgs('invite-1')
        .resolves([
          uneProposition(2, 'B1601', ['14']),
          uneProposition(5, 'D1102', ['27'])
        ])
      referentielRomeRepository.recupererFiches
        .withArgs(['B1601', 'D1102'])
        .resolves([
          uneFiche('D1102', 'Boulanger / Boulangère'),
          uneFiche('B1601', 'Métallier')
        ])

      // When
      const result = await handler.handle(query)

      // Then
      expect(
        result.metiers.map(({ id, ordre, codeRome, libelle }) => ({
          id,
          ordre,
          codeRome,
          libelle
        }))
      ).to.deep.equal([
        {
          id: 'proposition-2',
          ordre: 2,
          codeRome: 'B1601',
          libelle: 'Métallier'
        },
        {
          id: 'proposition-5',
          ordre: 5,
          codeRome: 'D1102',
          libelle: 'Boulanger / Boulangère'
        }
      ])
      expect(result.metiers[1].raisons).to.deep.equal([
        { codeCentreInteret: '27', libelle: 'Cuisiner' }
      ])
    })

    it("renvoie une liste vide quand le jeune n'a aucun favori", async () => {
      // Given
      metierFavoriRepository.recupererDuJeune.resolves([])
      referentielRomeRepository.recupererFiches.resolves([])

      // When
      const result = await handler.handle(query)

      // Then
      expect(result).to.deep.equal({ metiers: [] })
    })

    it("ignore un favori dont la fiche n'est plus dans le référentiel", async () => {
      // Given
      metierFavoriRepository.recupererDuJeune.resolves([
        uneProposition(1, 'D1102', ['27']),
        uneProposition(2, 'B1601', ['14'])
      ])
      referentielRomeRepository.recupererFiches.resolves([
        uneFiche('B1601', 'Métallier')
      ])

      // When
      const result = await handler.handle(query)

      // Then
      expect(result.metiers.map(({ codeRome }) => codeRome)).to.deep.equal([
        'B1601'
      ])
    })
  })
})
