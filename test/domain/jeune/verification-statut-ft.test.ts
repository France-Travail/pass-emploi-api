import { DateTime } from 'luxon'
import { VerificationStatutFT } from '../../../src/domain/jeune/verification-statut-ft'
import { Profil } from '../../../src/domain/profil'
import { expect } from '../../utils'

const maintenant = DateTime.fromISO('2026-12-08T10:00:00.000Z')

function uneVerification(
  overrides: Partial<VerificationStatutFT> = {}
): VerificationStatutFT {
  return {
    idJeune: 'id-jeune',
    structure: Profil.Structure.FRANCE_TRAVAIL,
    dispositif: Profil.Dispositif.ESPACE_CANDIDAT,
    aUnConseiller: false,
    aReverifier: false,
    ...overrides
  }
}

describe('VerificationStatutFT', () => {
  describe('doitVerifierStatutFT', () => {
    it('vérifie un jeune non accompagné jamais vérifié', () => {
      expect(
        VerificationStatutFT.doitVerifierStatutFT(uneVerification(), maintenant)
      ).to.be.true()
    })

    it("vérifie aussi un demandeur d'emploi", () => {
      expect(
        VerificationStatutFT.doitVerifierStatutFT(
          uneVerification({
            dispositif: Profil.Dispositif.DEMANDEUR_D_EMPLOI
          }),
          maintenant
        )
      ).to.be.true()
    })

    describe("jeune qui n'est pas un jeune FT non accompagné", () => {
      it('ne vérifie pas un jeune MILO', () => {
        expect(
          VerificationStatutFT.doitVerifierStatutFT(
            uneVerification({
              structure: Profil.Structure.MILO,
              dispositif: Profil.Dispositif.CEJ
            }),
            maintenant
          )
        ).to.be.false()
      })

      it("ne vérifie pas un jeune FT accompagné (dispositif d'accompagnement)", () => {
        expect(
          VerificationStatutFT.doitVerifierStatutFT(
            uneVerification({
              dispositif: Profil.Dispositif.CEJ,
              aUnConseiller: true
            }),
            maintenant
          )
        ).to.be.false()
      })

      it('ne vérifie pas un jeune qui a un conseiller, même avec un dispositif non accompagné', () => {
        expect(
          VerificationStatutFT.doitVerifierStatutFT(
            uneVerification({ aUnConseiller: true }),
            maintenant
          )
        ).to.be.false()
      })

      it('ne vérifie pas un jeune Conseil départemental', () => {
        expect(
          VerificationStatutFT.doitVerifierStatutFT(
            uneVerification({
              structure: Profil.Structure.CONSEIL_DEPARTEMENTAL,
              dispositif: null
            }),
            maintenant
          )
        ).to.be.false()
      })

      it("ne vérifie pas un jeune marqué à revérifier s'il n'est plus non accompagné", () => {
        expect(
          VerificationStatutFT.doitVerifierStatutFT(
            uneVerification({ aReverifier: true, aUnConseiller: true }),
            maintenant
          )
        ).to.be.false()
      })
    })

    describe('à revérifier', () => {
      it('vérifie malgré une vérification de moins de 24 h', () => {
        expect(
          VerificationStatutFT.doitVerifierStatutFT(
            uneVerification({
              aReverifier: true,
              dateVerification: maintenant.minus({ minutes: 5 })
            }),
            maintenant
          )
        ).to.be.true()
      })

      it("ne vérifie pas si la dernière tentative a échoué il y a moins d'1 h", () => {
        expect(
          VerificationStatutFT.doitVerifierStatutFT(
            uneVerification({
              aReverifier: true,
              dateEchec: maintenant.minus({ minutes: 59 })
            }),
            maintenant
          )
        ).to.be.false()
      })
    })

    describe('échec récent', () => {
      it("ne vérifie pas moins d'1 h après un échec", () => {
        expect(
          VerificationStatutFT.doitVerifierStatutFT(
            uneVerification({
              dateEchec: maintenant.minus({ minutes: 59, seconds: 59 })
            }),
            maintenant
          )
        ).to.be.false()
      })

      it('vérifie exactement 1 h après un échec', () => {
        expect(
          VerificationStatutFT.doitVerifierStatutFT(
            uneVerification({ dateEchec: maintenant.minus({ hours: 1 }) }),
            maintenant
          )
        ).to.be.true()
      })
    })

    describe('vérification récente', () => {
      it('ne vérifie pas moins de 24 h après une vérification', () => {
        expect(
          VerificationStatutFT.doitVerifierStatutFT(
            uneVerification({
              dateVerification: maintenant.minus({ hours: 23, minutes: 59 })
            }),
            maintenant
          )
        ).to.be.false()
      })

      it('vérifie exactement 24 h après une vérification', () => {
        expect(
          VerificationStatutFT.doitVerifierStatutFT(
            uneVerification({
              dateVerification: maintenant.minus({ hours: 24 })
            }),
            maintenant
          )
        ).to.be.true()
      })

      it('vérifie plus de 24 h après une vérification, même après un échec ancien', () => {
        expect(
          VerificationStatutFT.doitVerifierStatutFT(
            uneVerification({
              dateVerification: maintenant.minus({ days: 3 }),
              dateEchec: maintenant.minus({ days: 2 })
            }),
            maintenant
          )
        ).to.be.true()
      })
    })
  })

  describe('enregistrerEchec', () => {
    it("enregistre la date d'échec sans rien toucher d'autre", () => {
      const verification = uneVerification({ aReverifier: true })

      expect(
        VerificationStatutFT.enregistrerEchec(verification, maintenant)
      ).to.deep.equal({ ...verification, dateEchec: maintenant })
    })
  })

  describe('enregistrerVerification', () => {
    it('enregistre la date et lève le marqueur à revérifier quand le dispositif est inchangé', () => {
      const verification = uneVerification({ aReverifier: true })

      expect(
        VerificationStatutFT.enregistrerVerification(
          verification,
          Profil.Dispositif.ESPACE_CANDIDAT,
          maintenant
        )
      ).to.deep.equal({
        ...verification,
        dateVerification: maintenant,
        aReverifier: false
      })
    })

    it("passe d'espace candidat à demandeur d'emploi (cas 1)", () => {
      expect(
        VerificationStatutFT.enregistrerVerification(
          uneVerification({ dispositif: Profil.Dispositif.ESPACE_CANDIDAT }),
          Profil.Dispositif.DEMANDEUR_D_EMPLOI,
          maintenant
        ).dispositif
      ).to.equal(Profil.Dispositif.DEMANDEUR_D_EMPLOI)
    })

    it("passe de demandeur d'emploi à espace candidat (cas 2)", () => {
      expect(
        VerificationStatutFT.enregistrerVerification(
          uneVerification({
            dispositif: Profil.Dispositif.DEMANDEUR_D_EMPLOI
          }),
          Profil.Dispositif.ESPACE_CANDIDAT,
          maintenant
        ).dispositif
      ).to.equal(Profil.Dispositif.ESPACE_CANDIDAT)
    })

    it("garde le dispositif d'un jeune repris par un conseiller entre-temps", () => {
      const repris = uneVerification({
        dispositif: Profil.Dispositif.CEJ,
        aUnConseiller: true
      })

      expect(
        VerificationStatutFT.enregistrerVerification(
          repris,
          Profil.Dispositif.DEMANDEUR_D_EMPLOI,
          maintenant
        )
      ).to.deep.equal({
        ...repris,
        dateVerification: maintenant,
        aReverifier: false
      })
    })
  })
})
