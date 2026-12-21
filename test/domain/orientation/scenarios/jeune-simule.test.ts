import { expect } from 'chai'
import { JeuneSimule, decider } from './jeune-simule'
import {
  Decision,
  ProfilJeune,
  profilVide,
  Verdict
} from './scenario-orientation'

const AMBULANCIER = 'J1305'
const AUXILIAIRE_AMBULANCIER = 'J1310'
const AIDE_SOIGNANT = 'J1501'
const INFIRMIER = 'J1506'
const EDUCATEUR_SPORTIF = 'G1204'
const ASSISTANT_RH = 'M1502'

function fiche(codes: string[], decision: Decision): Verdict {
  return { cible: { portee: 'FICHE', codes }, decision }
}

function domaine(codes: string[], decision: Decision): Verdict {
  return { cible: { portee: 'DOMAINE', codes }, decision }
}

function profil(partiel: Partial<ProfilJeune>): ProfilJeune {
  return { ...profilVide(), ...partiel }
}

describe('decider', () => {
  describe('verdicts sans condition', () => {
    it('suit le verdict du domaine de la fiche', () => {
      // Given
      const jeune = profil({ verdicts: [domaine(['M'], 'PAS_INTERESSE')] })

      // When
      const reponse = decider(jeune, [], ASSISTANT_RH)

      // Then
      expect(reponse).to.deep.equal({ decision: 'PAS_INTERESSE', jugee: true })
    })

    it("applique le verdict d'une fiche listée parmi plusieurs", () => {
      // Given
      const jeune = profil({
        verdicts: [fiche([AMBULANCIER, AIDE_SOIGNANT], 'INTERESSE')]
      })

      // When
      const reponse = decider(jeune, [], AIDE_SOIGNANT)

      // Then
      expect(reponse).to.deep.equal({ decision: 'INTERESSE', jugee: true })
    })

    it('donne la priorité au verdict de la fiche sur celui de son domaine', () => {
      // Given
      const jeune = profil({
        verdicts: [
          domaine(['J'], 'PAS_INTERESSE'),
          fiche([AMBULANCIER], 'INTERESSE')
        ]
      })

      // When
      const reponse = decider(jeune, [], AMBULANCIER)

      // Then
      expect(reponse).to.deep.equal({ decision: 'INTERESSE', jugee: true })
    })
  })

  describe('règles conditionnelles', () => {
    const jeune = profil({
      verdicts: [domaine(['J'], 'PAS_INTERESSE')],
      regles: [
        {
          conditionA_VU: AMBULANCIER,
          verdicts: [
            fiche([AMBULANCIER, AUXILIAIRE_AMBULANCIER], 'INTERESSE'),
            fiche([INFIRMIER], 'PAS_INTERESSE')
          ]
        }
      ]
    })

    it("ne s'applique pas tant que la fiche déclencheuse n'a pas été vue", () => {
      // When
      const reponse = decider(
        jeune,
        [EDUCATEUR_SPORTIF],
        AUXILIAIRE_AMBULANCIER
      )

      // Then
      expect(reponse).to.deep.equal({ decision: 'PAS_INTERESSE', jugee: true })
    })

    it("s'applique dès que la fiche déclencheuse a été vue plus tôt", () => {
      // When
      const reponse = decider(jeune, [AMBULANCIER], AUXILIAIRE_AMBULANCIER)

      // Then
      expect(reponse).to.deep.equal({ decision: 'INTERESSE', jugee: true })
    })

    it('compte la carte affichée comme vue', () => {
      // When
      const reponse = decider(jeune, [], AMBULANCIER)

      // Then
      expect(reponse).to.deep.equal({ decision: 'INTERESSE', jugee: true })
    })

    it('donne la priorité à la règle active sur un verdict sans condition', () => {
      // When
      const reponse = decider(jeune, [AMBULANCIER], AUXILIAIRE_AMBULANCIER)
      const hors = decider(jeune, [], AUXILIAIRE_AMBULANCIER)

      // Then
      expect(reponse.decision).to.equal('INTERESSE')
      expect(hors.decision).to.equal('PAS_INTERESSE')
    })

    it("donne la priorité à un verdict de domaine d'une règle active sur un verdict de fiche sans condition", () => {
      // Given
      const jeuneDomaine = profil({
        verdicts: [fiche([AIDE_SOIGNANT], 'PAS_INTERESSE')],
        regles: [
          {
            conditionA_VU: EDUCATEUR_SPORTIF,
            verdicts: [domaine(['J'], 'INTERESSE')]
          }
        ]
      })

      // When
      const reponse = decider(jeuneDomaine, [EDUCATEUR_SPORTIF], AIDE_SOIGNANT)

      // Then
      expect(reponse.decision).to.equal('INTERESSE')
    })

    it('garde un refus explicite après le déclenchement', () => {
      // When
      const reponse = decider(jeune, [AMBULANCIER], INFIRMIER)

      // Then
      expect(reponse).to.deep.equal({ decision: 'PAS_INTERESSE', jugee: true })
    })

    it("donne la priorité à la fiche sur le domaine au sein d'une règle active", () => {
      // Given
      const jeuneMixte = profil({
        regles: [
          {
            conditionA_VU: AMBULANCIER,
            verdicts: [
              domaine(['J'], 'PAS_INTERESSE'),
              fiche([AIDE_SOIGNANT], 'INTERESSE')
            ]
          }
        ]
      })

      // When
      const reponse = decider(jeuneMixte, [AMBULANCIER], AIDE_SOIGNANT)

      // Then
      expect(reponse.decision).to.equal('INTERESSE')
    })
  })

  describe('fiche non jugée', () => {
    it('répond PAS_INTERESSE par prudence et le signale', () => {
      // Given
      const jeune = profil({ verdicts: [domaine(['M'], 'INTERESSE')] })

      // When
      const reponse = decider(jeune, [], EDUCATEUR_SPORTIF)

      // Then
      expect(reponse).to.deep.equal({ decision: 'PAS_INTERESSE', jugee: false })
    })
  })
})

describe('JeuneSimule', () => {
  it('retient les fiches vues, carte courante comprise, et déclenche les règles', () => {
    // Given
    const jeune = new JeuneSimule(
      profil({
        verdicts: [domaine(['J'], 'PAS_INTERESSE')],
        regles: [
          {
            conditionA_VU: AMBULANCIER,
            verdicts: [fiche([AIDE_SOIGNANT], 'INTERESSE')]
          }
        ]
      })
    )

    // When
    const avant = jeune.repondre(AIDE_SOIGNANT)
    jeune.repondre(AMBULANCIER)
    const apres = jeune.repondre(AIDE_SOIGNANT)

    // Then
    expect(avant).to.equal('PAS_INTERESSE')
    expect(apres).to.equal('INTERESSE')
    expect(jeune.fichesVues).to.deep.equal([
      AIDE_SOIGNANT,
      AMBULANCIER,
      AIDE_SOIGNANT
    ])
  })

  it('compte les cartes non jugées', () => {
    // Given
    const jeune = new JeuneSimule(
      profil({ verdicts: [domaine(['M'], 'PAS_INTERESSE')] })
    )

    // When
    jeune.repondre(ASSISTANT_RH)
    jeune.repondre(EDUCATEUR_SPORTIF)
    jeune.repondre(AMBULANCIER)

    // Then
    expect(jeune.nombreDeCartesNonJugees).to.equal(2)
  })
})
