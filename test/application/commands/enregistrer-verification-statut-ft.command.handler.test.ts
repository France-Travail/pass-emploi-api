import { ConfigService } from '@nestjs/config'
import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { DateTime } from 'luxon'
import { SinonSandbox } from 'sinon'
import {
  EnregistrerVerificationStatutFTCommand,
  EnregistrerVerificationStatutFTCommandHandler
} from '../../../src/application/commands/enregistrer-verification-statut-ft.command.handler'
import { queryModelAvecStatutFT } from '../../../src/application/queries/query-models/authentification.query-model'
import { Transaction } from '../../../src/building-blocks/transaction'
import { NonTrouveError } from '../../../src/building-blocks/types/domain-error'
import {
  failure,
  Result,
  success
} from '../../../src/building-blocks/types/result'
import { Authentification } from '../../../src/domain/authentification'
import { VerificationStatutFT } from '../../../src/domain/jeune/verification-statut-ft'
import { Profil } from '../../../src/domain/profil'
import { DateService } from '../../../src/utils/date-service'
import { unUtilisateurJeune } from '../../fixtures/authentification.fixture'
import { unProfilFT } from '../../fixtures/profil.fixture'
import { createSandbox, expect, StubbedClass, stubClass } from '../../utils'

describe('EnregistrerVerificationStatutFTCommandHandler', () => {
  const maintenant = DateTime.fromISO('2026-12-08T10:00:00.000Z')
  const idAuthentification = 'sub-ft'
  const idJeune = 'id-jeune-ft'

  let verificationStatutFTRepository: StubbedType<VerificationStatutFT.Repository>
  let authentificationRepository: StubbedType<Authentification.Repository>
  let transactionService: StubbedType<Transaction.Service>
  let dateService: StubbedClass<DateService>
  let handler: EnregistrerVerificationStatutFTCommandHandler
  let sandbox: SinonSandbox

  const uneVerification = (
    overrides: Partial<VerificationStatutFT> = {}
  ): VerificationStatutFT => ({
    idJeune,
    structure: Profil.Structure.FRANCE_TRAVAIL,
    dispositif: Profil.Dispositif.ESPACE_CANDIDAT,
    aUnConseiller: false,
    aReverifier: true,
    dateVerification: maintenant.minus({ days: 3 }),
    ...overrides
  })

  const leJeuneEnBaseEst = (
    dispositif: Profil.Dispositif
  ): Authentification.Utilisateur => {
    const utilisateur = unUtilisateurJeune({
      id: idJeune,
      idAuthentification,
      profil: unProfilFT(dispositif)
    })
    authentificationRepository.getJeuneById
      .withArgs(idJeune)
      .resolves(utilisateur)
    return utilisateur
  }

  beforeEach(() => {
    sandbox = createSandbox()
    verificationStatutFTRepository = stubInterface(sandbox)
    authentificationRepository = stubInterface(sandbox)
    transactionService = stubInterface(sandbox)
    transactionService.executer.callsFake((operation: () => Promise<Result>) =>
      operation()
    )
    dateService = stubClass(DateService)
    dateService.now.returns(maintenant)

    handler = new EnregistrerVerificationStatutFTCommandHandler(
      verificationStatutFTRepository,
      authentificationRepository,
      transactionService,
      new ConfigService({ features: { verificationStatutFT: true } }),
      dateService
    )
  })

  afterEach(() => {
    sandbox.restore()
  })

  describe('handle', () => {
    it("enregistre seulement la date d'échec sur un échec", async () => {
      // Given
      const verification = uneVerification()
      verificationStatutFTRepository.getPourMiseAJour
        .withArgs(idAuthentification)
        .resolves(verification)
      const utilisateur = leJeuneEnBaseEst(Profil.Dispositif.ESPACE_CANDIDAT)
      const command: EnregistrerVerificationStatutFTCommand = {
        idAuthentification,
        resultat: { echec: true }
      }

      // When
      const result = await handler.handle(command)

      // Then
      expect(
        verificationStatutFTRepository.save
      ).to.have.been.calledOnceWithExactly({
        ...verification,
        dateEchec: maintenant
      })
      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(utilisateur, false))
      )
    })

    it('enregistre la date et lève le marqueur quand le dispositif est inchangé', async () => {
      // Given
      const verification = uneVerification()
      verificationStatutFTRepository.getPourMiseAJour
        .withArgs(idAuthentification)
        .resolves(verification)
      const utilisateur = leJeuneEnBaseEst(Profil.Dispositif.ESPACE_CANDIDAT)

      // When
      const result = await handler.handle({
        idAuthentification,
        resultat: { dispositif: Profil.Dispositif.ESPACE_CANDIDAT }
      })

      // Then
      expect(
        verificationStatutFTRepository.save
      ).to.have.been.calledOnceWithExactly({
        ...verification,
        dateVerification: maintenant,
        aReverifier: false
      })
      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(utilisateur, false))
      )
    })

    it("passe le jeune d'espace candidat à demandeur d'emploi (cas 1) et renvoie le profil à jour", async () => {
      // Given
      const verification = uneVerification({
        dispositif: Profil.Dispositif.ESPACE_CANDIDAT
      })
      verificationStatutFTRepository.getPourMiseAJour
        .withArgs(idAuthentification)
        .resolves(verification)
      const utilisateur = leJeuneEnBaseEst(Profil.Dispositif.DEMANDEUR_D_EMPLOI)

      // When
      const result = await handler.handle({
        idAuthentification,
        resultat: { dispositif: Profil.Dispositif.DEMANDEUR_D_EMPLOI }
      })

      // Then
      expect(
        verificationStatutFTRepository.save
      ).to.have.been.calledOnceWithExactly({
        ...verification,
        dispositif: Profil.Dispositif.DEMANDEUR_D_EMPLOI,
        dateVerification: maintenant,
        aReverifier: false
      })
      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(utilisateur, false))
      )
    })

    it("passe le jeune de demandeur d'emploi à espace candidat (cas 2)", async () => {
      // Given
      const verification = uneVerification({
        dispositif: Profil.Dispositif.DEMANDEUR_D_EMPLOI
      })
      verificationStatutFTRepository.getPourMiseAJour
        .withArgs(idAuthentification)
        .resolves(verification)
      leJeuneEnBaseEst(Profil.Dispositif.ESPACE_CANDIDAT)

      // When
      await handler.handle({
        idAuthentification,
        resultat: { dispositif: Profil.Dispositif.ESPACE_CANDIDAT }
      })

      // Then
      expect(
        verificationStatutFTRepository.save
      ).to.have.been.calledOnceWithExactly({
        ...verification,
        dispositif: Profil.Dispositif.ESPACE_CANDIDAT,
        dateVerification: maintenant,
        aReverifier: false
      })
    })

    it("garde le dispositif d'un jeune repris par un conseiller entre-temps", async () => {
      // Given
      const verification = uneVerification({
        dispositif: Profil.Dispositif.CEJ,
        aUnConseiller: true
      })
      verificationStatutFTRepository.getPourMiseAJour
        .withArgs(idAuthentification)
        .resolves(verification)
      const utilisateur = leJeuneEnBaseEst(Profil.Dispositif.CEJ)

      // When
      const result = await handler.handle({
        idAuthentification,
        resultat: { dispositif: Profil.Dispositif.DEMANDEUR_D_EMPLOI }
      })

      // Then
      expect(
        verificationStatutFTRepository.save
      ).to.have.been.calledOnceWithExactly({
        ...verification,
        dateVerification: maintenant,
        aReverifier: false
      })
      expect(result).to.deep.equal(
        success(queryModelAvecStatutFT(utilisateur, false))
      )
    })

    it('enregistre dans une transaction', async () => {
      // Given
      verificationStatutFTRepository.getPourMiseAJour.resolves(
        uneVerification()
      )
      leJeuneEnBaseEst(Profil.Dispositif.ESPACE_CANDIDAT)

      // When
      await handler.handle({ idAuthentification, resultat: { echec: true } })

      // Then
      expect(transactionService.executer).to.have.been.calledOnce()
    })

    it('renvoie non trouvé pour un jeune inconnu', async () => {
      // Given
      verificationStatutFTRepository.getPourMiseAJour.resolves(undefined)

      // When
      const result = await handler.handle({
        idAuthentification,
        resultat: { echec: true }
      })

      // Then
      expect(result).to.deep.equal(
        failure(new NonTrouveError('Jeune', idAuthentification))
      )
      expect(verificationStatutFTRepository.save).not.to.have.been.called()
    })
  })
})
