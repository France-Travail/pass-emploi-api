import { ConfigService } from '@nestjs/config'
import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { DateTime } from 'luxon'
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
import { VerificationStatutFT } from '../../../src/domain/jeune/verification-statut-ft'
import { DateService } from '../../../src/utils/date-service'
import { StubbedClass, stubClass } from '../../utils'
import { NonTrouveError } from '../../../src/building-blocks/types/domain-error'
import { Profil } from '../../../src/domain/profil'
import { unProfilFT, unProfilMilo } from '../../fixtures/profil.fixture'

describe('GetUtilisateurQueryHandler', () => {
  const maintenant = DateTime.fromISO('2026-12-08T10:00:00.000Z')
  let authentificationRepository: StubbedType<Authentification.Repository>
  let verificationStatutFTRepository: StubbedType<VerificationStatutFT.Repository>
  let dateService: StubbedClass<DateService>
  let getUtilisateurQueryHandler: GetUtilisateurQueryHandler
  let sandbox: SinonSandbox

  const construireHandler = (
    verificationStatutFT: boolean
  ): GetUtilisateurQueryHandler =>
    new GetUtilisateurQueryHandler(
      authentificationRepository,
      verificationStatutFTRepository,
      new ConfigService({ features: { verificationStatutFT } }),
      dateService
    )

  beforeEach(() => {
    sandbox = createSandbox()
    authentificationRepository = stubInterface(sandbox)
    verificationStatutFTRepository = stubInterface(sandbox)
    dateService = stubClass(DateService)
    dateService.now.returns(maintenant)

    getUtilisateurQueryHandler = construireHandler(true)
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
  })

  describe('doitVerifierStatutFT', () => {
    const jeuneEspaceCandidat = unUtilisateurJeune({
      id: 'id-jeune-ft',
      profil: unProfilFT(Profil.Dispositif.ESPACE_CANDIDAT)
    })
    const queryJeuneFT: GetUtilisateurQuery = {
      idAuthentification: 'sub-ft',
      typeUtilisateur: Authentification.Type.JEUNE,
      profil: unProfilFT(Profil.Dispositif.ESPACE_CANDIDAT)
    }
    const uneVerification = (
      overrides: Partial<VerificationStatutFT> = {}
    ): VerificationStatutFT => ({
      idJeune: 'id-jeune-ft',
      structure: Profil.Structure.FRANCE_TRAVAIL,
      dispositif: Profil.Dispositif.ESPACE_CANDIDAT,
      aUnConseiller: false,
      aReverifier: false,
      ...overrides
    })
    const attendreQue = async (
      verification: VerificationStatutFT,
      doitVerifierStatutFT: boolean
    ): Promise<void> => {
      // Given
      authentificationRepository.getJeuneByStructureEtDispositifs.resolves(
        jeuneEspaceCandidat
      )
      verificationStatutFTRepository.get
        .withArgs('id-jeune-ft')
        .resolves(verification)

      // When
      const result = await getUtilisateurQueryHandler.handle(queryJeuneFT)

      // Then
      expect(result).to.deep.equal(
        success(
          queryModelAvecStatutFT(jeuneEspaceCandidat, doitVerifierStatutFT)
        )
      )
    }

    it('vaut true pour un jeune jamais vérifié', async () => {
      await attendreQue(uneVerification(), true)
    })

    it('vaut false pour un jeune vérifié il y a moins de 24 h', async () => {
      await attendreQue(
        uneVerification({ dateVerification: maintenant.minus({ hours: 2 }) }),
        false
      )
    })

    it("vaut false après un échec de moins d'1 h", async () => {
      await attendreQue(
        uneVerification({ dateEchec: maintenant.minus({ minutes: 10 }) }),
        false
      )
    })

    it('vaut true pour un jeune marqué à revérifier', async () => {
      await attendreQue(
        uneVerification({
          aReverifier: true,
          dateVerification: maintenant.minus({ hours: 2 })
        }),
        true
      )
    })

    it("vaut false quand le jeune n'a plus de ligne à vérifier", async () => {
      authentificationRepository.getJeuneByStructureEtDispositifs.resolves(
        jeuneEspaceCandidat
      )
      verificationStatutFTRepository.get.resolves(undefined)

      const result = await getUtilisateurQueryHandler.handle(queryJeuneFT)

      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(jeuneEspaceCandidat, false))
      )
    })

    it('vaut false pour un jeune FT accompagné, sans lire la vérification', async () => {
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
      expect(verificationStatutFTRepository.get).not.to.have.been.called()
    })

    it('vaut false pour un jeune MILO, sans lire la vérification', async () => {
      // Given
      const jeuneMilo = unUtilisateurJeune({
        profil: unProfilMilo(Profil.Dispositif.CEJ)
      })
      authentificationRepository.getJeuneByStructureEtDispositifs.resolves(
        jeuneMilo
      )

      // When
      const result = await getUtilisateurQueryHandler.handle({
        ...queryJeuneFT,
        profil: unProfilMilo()
      })

      // Then
      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(jeuneMilo, false))
      )
      expect(verificationStatutFTRepository.get).not.to.have.been.called()
    })

    it('vaut false pour un conseiller', async () => {
      // Given
      const conseillerFT = unUtilisateurConseiller({
        profil: unProfilFT(Profil.Dispositif.ESPACE_CANDIDAT)
      })
      authentificationRepository.getConseiller.resolves(conseillerFT)

      // When
      const result = await getUtilisateurQueryHandler.handle({
        ...queryJeuneFT,
        typeUtilisateur: Authentification.Type.CONSEILLER
      })

      // Then
      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(conseillerFT, false))
      )
      expect(verificationStatutFTRepository.get).not.to.have.been.called()
    })

    it("vaut false quand l'interrupteur est coupé, sans lire la vérification", async () => {
      // Given
      getUtilisateurQueryHandler = construireHandler(false)
      authentificationRepository.getJeuneByStructureEtDispositifs.resolves(
        jeuneEspaceCandidat
      )

      // When
      const result = await getUtilisateurQueryHandler.handle(queryJeuneFT)

      // Then
      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(jeuneEspaceCandidat, false))
      )
      expect(verificationStatutFTRepository.get).not.to.have.been.called()
    })
  })
})
