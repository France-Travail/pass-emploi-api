import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { SinonSandbox } from 'sinon'
import { Authentification } from 'src/domain/authentification'
import {
  unUtilisateurConseiller,
  unUtilisateurJeune
} from 'test/fixtures/authentification.fixture'
import {
  GetUtilisateurQuery,
  GetUtilisateurQueryHandler
} from '../../../src/application/queries/get-utilisateur.query.handler'
import { failure, success } from '../../../src/building-blocks/types/result'
import { createSandbox, expect } from '../../utils'
import { queryModelAvecStatutFT } from '../../../src/application/queries/query-models/authentification.query-model'
import {
  NonTraitableError,
  NonTraitableReason,
  NonTrouveError
} from '../../../src/building-blocks/types/domain-error'
import { Profil } from '../../../src/domain/profil'
import { unProfilFT, unProfilMilo } from '../../fixtures/profil.fixture'

describe('GetUtilisateurQueryHandler', () => {
  let authentificationRepository: StubbedType<Authentification.Repository>
  let getUtilisateurQueryHandler: GetUtilisateurQueryHandler
  let sandbox: SinonSandbox

  beforeEach(() => {
    sandbox = createSandbox()
    authentificationRepository = stubInterface(sandbox)

    getUtilisateurQueryHandler = new GetUtilisateurQueryHandler(
      authentificationRepository
    )
  })

  afterEach(() => {
    sandbox.restore()
  })

  describe('handle', () => {
    it('retourne le jeune utilisateur', async () => {
      // Given
      const query: GetUtilisateurQuery = {
        idAuthentification: 'test-sub',
        typeUtilisateur: Authentification.Type.JEUNE,
        profil: unProfilMilo()
      }
      authentificationRepository.getJeuneByStructureEtDispositifs
        .withArgs(query.idAuthentification, {
          structure: query.profil.structure
        })
        .returns(unUtilisateurJeune())

      // When
      const result = await getUtilisateurQueryHandler.handle(query)

      // Then
      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(unUtilisateurJeune(), false))
      )
    })
    it('retourne le jeune France Travail quel que soit le dispositif demandé', async () => {
      // Given
      const query: GetUtilisateurQuery = {
        idAuthentification: 'test-sub',
        typeUtilisateur: Authentification.Type.JEUNE,
        profil: unProfilFT(Profil.Dispositif.CEJ)
      }
      const jeuneBRSA = unUtilisateurJeune({
        profil: unProfilFT(Profil.Dispositif.BRSA)
      })
      authentificationRepository.getJeuneByStructureEtDispositifs
        .withArgs(query.idAuthentification, {
          structure: Profil.Structure.FRANCE_TRAVAIL
        })
        .returns(jeuneBRSA)

      // When
      const result = await getUtilisateurQueryHandler.handle(query)

      // Then
      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(jeuneBRSA, false))
      )
    })
    it('retourne le conseiller utilisateur', async () => {
      // Given
      const query: GetUtilisateurQuery = {
        idAuthentification: 'test-sub',
        typeUtilisateur: Authentification.Type.CONSEILLER,
        profil: unProfilMilo()
      }
      authentificationRepository.getConseiller
        .withArgs(query.idAuthentification)
        .returns(unUtilisateurConseiller())

      // When
      const result = await getUtilisateurQueryHandler.handle(query)

      // Then
      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(unUtilisateurConseiller(), false))
      )
    })
    it('retourne le conseiller France Travail quel que soit le dispositif demandé', async () => {
      // Given
      const query: GetUtilisateurQuery = {
        idAuthentification: 'test-sub',
        typeUtilisateur: Authentification.Type.CONSEILLER,
        profil: unProfilFT(Profil.Dispositif.CEJ)
      }
      const conseillerBRSA = unUtilisateurConseiller({
        profil: unProfilFT(Profil.Dispositif.BRSA)
      })
      authentificationRepository.getConseiller
        .withArgs(query.idAuthentification)
        .returns(conseillerBRSA)

      // When
      const result = await getUtilisateurQueryHandler.handle(query)

      // Then
      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(conseillerBRSA, false))
      )
    })
    it('retourne non trouvé quand conseiller avec mauvaise structure', async () => {
      // Given
      const query: GetUtilisateurQuery = {
        idAuthentification: 'test-sub',
        typeUtilisateur: Authentification.Type.CONSEILLER,
        profil: unProfilFT()
      }
      authentificationRepository.getConseiller
        .withArgs(query.idAuthentification)
        .returns(unUtilisateurConseiller())

      // When
      const result = await getUtilisateurQueryHandler.handle(query)

      // Then
      expect(result).to.deep.equal(
        failure(new NonTrouveError('Utilisateur', query.idAuthentification))
      )
    })
    it('retourne non trouvé', async () => {
      // Given
      const query: GetUtilisateurQuery = {
        idAuthentification: 'test-sub',
        typeUtilisateur: Authentification.Type.JEUNE,
        profil: unProfilFT(Profil.Dispositif.BRSA)
      }
      authentificationRepository.getJeuneByStructureEtDispositifs
        .withArgs(query.idAuthentification, {
          structure: query.profil.structure
        })
        .returns(undefined)

      // When
      const result = await getUtilisateurQueryHandler.handle(query)

      // Then
      expect(result).to.deep.equal(
        failure(new NonTrouveError('Utilisateur', query.idAuthentification))
      )
    })
    it("retourne non traitable quand l'identifiant est l'ancien d'un jeune rattaché à une Mission Locale", async () => {
      // Given
      const query: GetUtilisateurQuery = {
        idAuthentification: 'sub-france-travail',
        typeUtilisateur: Authentification.Type.JEUNE,
        profil: unProfilFT()
      }
      authentificationRepository.getJeuneByStructureEtDispositifs
        .withArgs(query.idAuthentification, {
          structure: query.profil.structure
        })
        .returns(undefined)
      authentificationRepository.getJeuneMiloByIdAuthentificationPrecedent
        .withArgs(query.idAuthentification)
        .resolves(
          unUtilisateurJeune({
            idAuthentification: 'sub-milo',
            idAuthentificationPrecedent: query.idAuthentification,
            profil: unProfilMilo()
          })
        )

      // When
      const result = await getUtilisateurQueryHandler.handle(query)

      // Then
      expect(result).to.deep.equal(
        failure(
          new NonTraitableError(
            'Utilisateur',
            query.idAuthentification,
            NonTraitableReason.UTILISATEUR_RATTACHE_MILO
          )
        )
      )
    })
  })

  describe('doitVerifierStatutFT', () => {
    const queryJeuneFT: GetUtilisateurQuery = {
      idAuthentification: 'sub-ft',
      typeUtilisateur: Authentification.Type.JEUNE,
      profil: unProfilFT(Profil.Dispositif.ESPACE_CANDIDAT)
    }

    it('vaut true pour un jeune FT non accompagné', async () => {
      // Given
      const jeuneEspaceCandidat = unUtilisateurJeune({
        profil: unProfilFT(Profil.Dispositif.ESPACE_CANDIDAT)
      })
      authentificationRepository.getJeuneByStructureEtDispositifs.resolves(
        jeuneEspaceCandidat
      )

      // When
      const result = await getUtilisateurQueryHandler.handle(queryJeuneFT)

      // Then
      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(jeuneEspaceCandidat, true))
      )
    })

    it('vaut false pour un jeune FT accompagné', async () => {
      // Given
      const jeuneCEJ = unUtilisateurJeune({ profil: unProfilFT() })
      authentificationRepository.getJeuneByStructureEtDispositifs.resolves(
        jeuneCEJ
      )

      // When
      const result = await getUtilisateurQueryHandler.handle(queryJeuneFT)

      // Then
      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(jeuneCEJ, false))
      )
    })
  })
})
