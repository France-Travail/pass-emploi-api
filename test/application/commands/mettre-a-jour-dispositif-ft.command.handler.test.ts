import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { SinonSandbox } from 'sinon'
import { MettreAJourDispositifFTCommandHandler } from '../../../src/application/commands/mettre-a-jour-dispositif-ft.command.handler'
import { queryModelFromUtilisateur } from '../../../src/application/queries/query-models/authentification.query-model'
import { NonTrouveError } from '../../../src/building-blocks/types/domain-error'
import { failure, success } from '../../../src/building-blocks/types/result'
import { Authentification } from '../../../src/domain/authentification'
import { Jeune } from '../../../src/domain/jeune/jeune'
import { Profil } from '../../../src/domain/profil'
import { unUtilisateurJeune } from '../../fixtures/authentification.fixture'
import { unProfilFT } from '../../fixtures/profil.fixture'
import { createSandbox, expect } from '../../utils'

describe('MettreAJourDispositifFTCommandHandler', () => {
  const idAuthentification = 'sub-ft'

  let jeuneRepository: StubbedType<Jeune.Repository>
  let authentificationRepository: StubbedType<Authentification.Repository>
  let handler: MettreAJourDispositifFTCommandHandler
  let sandbox: SinonSandbox

  beforeEach(() => {
    sandbox = createSandbox()
    jeuneRepository = stubInterface(sandbox)
    authentificationRepository = stubInterface(sandbox)
    handler = new MettreAJourDispositifFTCommandHandler(
      jeuneRepository,
      authentificationRepository
    )
  })

  afterEach(() => {
    sandbox.restore()
  })

  it("change le dispositif et renvoie l'utilisateur à jour", async () => {
    // Given
    jeuneRepository.changerDispositifNonAccompagne.resolves(true)
    const utilisateur = unUtilisateurJeune({
      idAuthentification,
      profil: unProfilFT(Profil.Dispositif.DEMANDEUR_D_EMPLOI)
    })
    authentificationRepository.getJeuneByStructureEtDispositifs
      .withArgs(idAuthentification, {
        structure: Profil.Structure.FRANCE_TRAVAIL
      })
      .resolves(utilisateur)

    // When
    const result = await handler.handle({
      idAuthentification,
      dispositif: Profil.Dispositif.DEMANDEUR_D_EMPLOI
    })

    // Then
    expect(
      jeuneRepository.changerDispositifNonAccompagne
    ).to.have.been.calledOnceWithExactly(
      idAuthentification,
      Profil.Dispositif.DEMANDEUR_D_EMPLOI
    )
    expect(result).to.deep.equal(
      success(queryModelFromUtilisateur(utilisateur))
    )
  })

  it("renvoie l'utilisateur tel qu'en base quand rien n'a changé", async () => {
    // Given
    jeuneRepository.changerDispositifNonAccompagne.resolves(false)
    const jeuneAccompagne = unUtilisateurJeune({
      idAuthentification,
      profil: unProfilFT(Profil.Dispositif.CEJ)
    })
    authentificationRepository.getJeuneByStructureEtDispositifs.resolves(
      jeuneAccompagne
    )

    // When
    const result = await handler.handle({
      idAuthentification,
      dispositif: Profil.Dispositif.ESPACE_CANDIDAT
    })

    // Then
    expect(result).to.deep.equal(
      success(queryModelFromUtilisateur(jeuneAccompagne))
    )
  })

  it("renvoie une erreur quand le jeune n'existe pas", async () => {
    // Given
    jeuneRepository.changerDispositifNonAccompagne.resolves(false)
    authentificationRepository.getJeuneByStructureEtDispositifs.resolves(
      undefined
    )

    // When
    const result = await handler.handle({
      idAuthentification,
      dispositif: Profil.Dispositif.ESPACE_CANDIDAT
    })

    // Then
    expect(result).to.deep.equal(
      failure(new NonTrouveError('Jeune', idAuthentification))
    )
  })
})
