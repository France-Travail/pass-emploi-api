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
  failure,
  success
} from '../../../../src/building-blocks/types/result'
import { AlgoOrientation } from '../../../../src/domain/orientation/algo-orientation'
import { Exploration } from '../../../../src/domain/orientation/exploration'
import { ReferentielRome } from '../../../../src/domain/orientation/referentiel-rome'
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
  let referentielRomeRepository: StubbedType<ReferentielRome.Repository>
  let algo: StubbedType<AlgoOrientation>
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
  const propositionDecidee: Exploration.Proposition = {
    ...proposition,
    decision: Exploration.Decision.AIME,
    dateDecision: maintenant.minus({ minutes: 1 })
  }
  const autreProposition: Exploration.Proposition = {
    id: 'proposition-2',
    ordre: 2,
    codeRome: 'B1601',
    dateMajFiche: maintenant.minus({ days: 1 }),
    raisons: ['14'],
    decision: Exploration.Decision.PASSE,
    dateDecision: maintenant.minus({ minutes: 2 })
  }
  const exploration: Exploration = {
    id: 'exploration-1',
    idJeune: 'invite-1',
    profil: unProfilInvite(),
    versionAlgo: 'v0',
    nbCandidates: 2,
    entrees: { codesCentreInteret: ['27', '14', '17'] },
    dateCreation: maintenant.minus({ minutes: 5 }),
    propositions: [proposition, autreProposition]
  }
  const ficheBoulanger: ReferentielRome.FicheMetier = {
    codeRome: 'D1102',
    libelle: 'Boulanger / Boulangère',
    definition: 'Le Boulanger…\nPrépare et réalise…',
    accesEmploi: null,
    contextesTravail: [
      { categorie: 'HORAIRE_ET_DUREE_TRAVAIL', libelle: 'Travail de nuit' }
    ]
  }
  const metierBoulanger = {
    id: 'proposition-1',
    ordre: 1,
    codeRome: 'D1102',
    libelle: 'Boulanger / Boulangère',
    definition: 'Le Boulanger…\nPrépare et réalise…',
    accesEmploi: null,
    contextesTravail: [
      { categorie: 'HORAIRE_ET_DUREE_TRAVAIL', libelle: 'Travail de nuit' }
    ],
    raisons: [{ codeCentreInteret: '27', libelle: 'Cuisiner' }],
    lienMetierScope:
      'https://candidat.francetravail.fr/metierscope/fiche-metier/D1102'
  }

  const ficheMetallier: ReferentielRome.FicheMetier = {
    codeRome: 'B1601',
    libelle: 'Métallier / Métallière',
    definition: 'Le Métallier…',
    accesEmploi: null,
    contextesTravail: []
  }
  const metierMetallier = {
    id: 'proposition-2',
    ordre: 2,
    codeRome: 'B1601',
    libelle: 'Métallier / Métallière',
    definition: 'Le Métallier…',
    accesEmploi: null,
    contextesTravail: [],
    raisons: [{ codeCentreInteret: '14', libelle: 'Travailler de mes mains' }],
    lienMetierScope:
      'https://candidat.francetravail.fr/metierscope/fiche-metier/B1601'
  }

  function construireHandler(
    configService: ConfigService
  ): DeciderPropositionOrientationCommandHandler {
    return new DeciderPropositionOrientationCommandHandler(
      jeuneAuthorizer,
      jeuneInviteAuthorizer,
      explorationRepository,
      referentielRomeRepository,
      algo,
      dateService,
      configService
    )
  }

  beforeEach(() => {
    jeuneAuthorizer = stubClass(JeuneAuthorizer)
    jeuneInviteAuthorizer = stubClass(JeuneInviteAuthorizer)
    const sandbox = createSandbox()
    explorationRepository = stubInterface(sandbox)
    referentielRomeRepository = stubInterface(sandbox)
    algo = stubInterface(sandbox)
    dateService = stubClass(DateService)
    dateService.now.returns(maintenant)
    referentielRomeRepository.recupererFiches.resolves([ficheBoulanger])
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
      const result = await handler.handle({
        ...command,
        idProposition: 'proposition-2',
        decision: Exploration.Decision.AIME
      })

      // Then
      expect(result).to.deep.equal(success({ resultat: null }))
      expect(
        explorationRepository.sauvegarderDecision
      ).to.have.been.calledOnceWithExactly({
        ...autreProposition,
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

    describe('quand il reste des propositions sans décision', () => {
      it("ne renvoie pas de résultat et ne clôture pas l'exploration", async () => {
        // Given
        explorationRepository.recupererDuJeune.resolves({
          ...exploration,
          propositions: [
            proposition,
            {
              ...autreProposition,
              decision: undefined,
              dateDecision: undefined
            }
          ]
        })

        // When
        const result = await handler.handle(command)

        // Then
        expect(result).to.deep.equal(success({ resultat: null }))
        expect(algo.retenir).not.to.have.been.called()
        expect(
          explorationRepository.sauvegarderResultat
        ).not.to.have.been.called()
      })
    })

    describe("quand la décision termine l'exploration", () => {
      function explorationRelueApres(
        decision: Exploration.Decision
      ): Exploration {
        return {
          ...exploration,
          propositions: [
            { ...proposition, decision, dateDecision: maintenant },
            autreProposition
          ]
        }
      }

      function stubLectures(...explorations: Exploration[]): void {
        explorations.forEach((lue, index) =>
          explorationRepository.recupererDuJeune.onCall(index).resolves(lue)
        )
      }

      const explorationAvantLaDerniere: Exploration = {
        ...exploration,
        propositions: [
          { ...proposition, decision: undefined, dateDecision: undefined },
          autreProposition
        ]
      }

      it("clôture l'exploration et renvoie les métiers retenus", async () => {
        // Given
        stubLectures(
          explorationAvantLaDerniere,
          explorationRelueApres(Exploration.Decision.AIME)
        )
        const propositionAimee: Exploration.Proposition = {
          ...proposition,
          decision: Exploration.Decision.AIME,
          dateDecision: maintenant
        }
        algo.retenir.returns([propositionAimee])
        explorationRepository.sauvegarderResultat.resolves(true)

        // When
        const result = await handler.handle(command)

        // Then
        expect(algo.retenir).to.have.been.calledOnceWithExactly([
          propositionAimee,
          autreProposition
        ])
        expect(
          explorationRepository.sauvegarderResultat
        ).to.have.been.calledOnceWithExactly({
          ...exploration,
          propositions: [
            { ...propositionAimee, dateFavori: maintenant },
            autreProposition
          ],
          resultat: { idsPropositions: ['proposition-1'], date: maintenant }
        })
        expect(
          referentielRomeRepository.recupererFiches
        ).to.have.been.calledOnceWithExactly(['D1102'])
        expect(result).to.deep.equal(
          success({ resultat: { metiers: [metierBoulanger] } })
        )
      })

      it("clôture l'exploration quand l'autre carte a été décidée en même temps", async () => {
        // Given
        const explorationLue: Exploration = {
          ...exploration,
          propositions: [
            { ...proposition, decision: undefined, dateDecision: undefined },
            {
              ...autreProposition,
              decision: undefined,
              dateDecision: undefined
            }
          ]
        }
        stubLectures(
          explorationLue,
          explorationRelueApres(Exploration.Decision.AIME)
        )
        algo.retenir.returns([proposition])
        explorationRepository.sauvegarderResultat.resolves(true)

        // When
        const result = await handler.handle(command)

        // Then
        expect(
          explorationRepository.sauvegarderResultat
        ).to.have.been.calledOnce()
        expect(result).to.deep.equal(
          success({ resultat: { metiers: [metierBoulanger] } })
        )
      })

      it("renvoie le résultat enregistré par l'autre requête quand il n'a pas pu être écrit", async () => {
        // Given
        const explorationClotureeParLAutre: Exploration = {
          ...explorationRelueApres(Exploration.Decision.AIME),
          resultat: {
            idsPropositions: ['proposition-2'],
            date: maintenant.minus({ seconds: 1 })
          }
        }
        stubLectures(
          explorationAvantLaDerniere,
          explorationRelueApres(Exploration.Decision.AIME),
          explorationClotureeParLAutre
        )
        algo.retenir.returns([proposition])
        explorationRepository.sauvegarderResultat.resolves(false)
        referentielRomeRepository.recupererFiches
          .withArgs(['B1601'])
          .resolves([ficheMetallier])

        // When
        const result = await handler.handle(command)

        // Then
        expect(result).to.deep.equal(
          success({ resultat: { metiers: [metierMetallier] } })
        )
      })

      it("renvoie un résultat vide quand aucun métier n'est retenu", async () => {
        // Given
        stubLectures(
          explorationAvantLaDerniere,
          explorationRelueApres(Exploration.Decision.PASSE)
        )
        algo.retenir.returns([])
        explorationRepository.sauvegarderResultat.resolves(true)

        // When
        const result = await handler.handle({
          ...command,
          decision: Exploration.Decision.PASSE
        })

        // Then
        expect(
          explorationRepository.sauvegarderResultat
        ).to.have.been.calledOnce()
        expect(result).to.deep.equal(success({ resultat: { metiers: [] } }))
      })

      it("ignore un métier retenu dont la fiche n'est plus dans le référentiel", async () => {
        // Given
        stubLectures(
          explorationAvantLaDerniere,
          explorationRelueApres(Exploration.Decision.AIME)
        )
        algo.retenir.returns([proposition])
        explorationRepository.sauvegarderResultat.resolves(true)
        referentielRomeRepository.recupererFiches.resolves([])

        // When
        const result = await handler.handle(command)

        // Then
        expect(result).to.deep.equal(success({ resultat: { metiers: [] } }))
      })
    })

    describe("quand l'exploration est déjà clôturée", () => {
      const explorationCloturee: Exploration = {
        ...exploration,
        propositions: [
          { ...propositionDecidee, dateFavori: maintenant.minus({ hours: 1 }) },
          autreProposition
        ],
        resultat: {
          idsPropositions: ['proposition-1'],
          date: maintenant.minus({ hours: 1 })
        }
      }

      it('renvoie le même résultat quand la décision est rejouée, sans le recalculer', async () => {
        // Given
        explorationRepository.recupererDuJeune.resolves(explorationCloturee)

        // When
        const result = await handler.handle(command)

        // Then
        expect(result).to.deep.equal(
          success({ resultat: { metiers: [metierBoulanger] } })
        )
        expect(algo.retenir).not.to.have.been.called()
        expect(
          explorationRepository.sauvegarderResultat
        ).not.to.have.been.called()
      })

      it('enregistre une décision changée mais renvoie le même résultat, sans le recalculer', async () => {
        // Given
        explorationRepository.recupererDuJeune.resolves(explorationCloturee)

        // When
        const result = await handler.handle({
          ...command,
          decision: Exploration.Decision.PASSE
        })

        // Then
        expect(
          explorationRepository.sauvegarderDecision
        ).to.have.been.calledOnceWithExactly({
          ...explorationCloturee.propositions[0],
          decision: Exploration.Decision.PASSE,
          dateDecision: maintenant
        })
        expect(result).to.deep.equal(
          success({ resultat: { metiers: [metierBoulanger] } })
        )
        expect(algo.retenir).not.to.have.been.called()
        expect(
          explorationRepository.sauvegarderResultat
        ).not.to.have.been.called()
      })
    })
  })
})
