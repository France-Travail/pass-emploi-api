import { Authentification } from '../../../src/domain/authentification'
import { VerificationStatutFT } from '../../../src/domain/jeune/verification-statut-ft'
import { Profil } from '../../../src/domain/profil'
import { expect } from '../../utils'

describe('VerificationStatutFT', () => {
  describe('doitVerifierStatutFT', () => {
    const unJeune = (
      profil: Profil
    ): Pick<Authentification.Utilisateur, 'type' | 'profil'> => ({
      type: Authentification.Type.JEUNE,
      profil
    })

    it('vaut true pour un jeune FT en espace candidat', () => {
      expect(
        VerificationStatutFT.doitVerifierStatutFT(
          unJeune({
            structure: Profil.Structure.FRANCE_TRAVAIL,
            dispositif: Profil.Dispositif.ESPACE_CANDIDAT
          })
        )
      ).to.be.true()
    })

    it("vaut true pour un jeune FT demandeur d'emploi", () => {
      expect(
        VerificationStatutFT.doitVerifierStatutFT(
          unJeune({
            structure: Profil.Structure.FRANCE_TRAVAIL,
            dispositif: Profil.Dispositif.DEMANDEUR_D_EMPLOI
          })
        )
      ).to.be.true()
    })

    it('vaut false pour un jeune FT accompagné', () => {
      expect(
        VerificationStatutFT.doitVerifierStatutFT(
          unJeune({
            structure: Profil.Structure.FRANCE_TRAVAIL,
            dispositif: Profil.Dispositif.CEJ
          })
        )
      ).to.be.false()
    })

    it("vaut false pour un jeune d'une autre structure", () => {
      expect(
        VerificationStatutFT.doitVerifierStatutFT(
          unJeune({
            structure: Profil.Structure.MILO,
            dispositif: Profil.Dispositif.CEJ
          })
        )
      ).to.be.false()
    })

    it('vaut false pour un conseiller', () => {
      expect(
        VerificationStatutFT.doitVerifierStatutFT({
          type: Authentification.Type.CONSEILLER,
          profil: {
            structure: Profil.Structure.FRANCE_TRAVAIL,
            dispositif: Profil.Dispositif.ESPACE_CANDIDAT
          }
        })
      ).to.be.false()
    })
  })
})
