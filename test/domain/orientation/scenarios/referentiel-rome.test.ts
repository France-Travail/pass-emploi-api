import { expect } from 'chai'
import { ReferentielRome } from './referentiel-rome'

describe('ReferentielRome', () => {
  const referentiel = ReferentielRome.charger()

  describe('fiche', () => {
    it('retrouve une fiche par son libellé exact', () => {
      expect(referentiel.fiche('Ambulancier / Ambulancière')).to.equal('J1305')
    })

    it("ignore la casse, les accents et l'apostrophe typographique", () => {
      expect(
        referentiel.fiche('éducateur SPORTIF / educatrice sportive')
      ).to.equal('G1204')
      expect(referentiel.fiche('Mosaïste d’art')).to.equal('B1102')
    })

    it('refuse un libellé inconnu et propose le plus proche', () => {
      expect(() =>
        referentiel.fiche('Sportif / Sportive professionnel(le)')
      ).to.throw(
        'Vouliez-vous dire : « Sportif professionnel / Sportive professionnelle »'
      )
    })

    it('refuse un libellé ambigu en listant les codes', () => {
      // Given
      const ambigu = new ReferentielRome({
        fiches: [
          { code: 'A1', libelle: 'Éleveur' },
          { code: 'A2', libelle: 'Eleveur' }
        ],
        domaines: [],
        pastilles: []
      })

      // When / Then
      expect(() => ambigu.fiche('eleveur')).to.throw('ambigu')
      expect(() => ambigu.fiche('eleveur')).to.throw('A1, A2')
    })
  })

  describe('domaine', () => {
    it('retrouve le code de la lettre du grand domaine', () => {
      expect(referentiel.domaine('Santé')).to.equal('J')
      expect(
        referentiel.domaine(
          'Hôtellerie-restauration, tourisme, loisirs et animation'
        )
      ).to.equal('G')
    })

    it("propose le grand domaine le plus proche d'un domaine fin", () => {
      expect(() => referentiel.domaine('Transport routier')).to.throw(
        '« Transport et Logistique »'
      )
    })
  })

  describe('pastille', () => {
    it("retrouve le code d'une pastille connue", () => {
      expect(referentiel.pastille("J'aime l'activité physique")).to.equal('13')
    })

    it('refuse une pastille inconnue en listant les pastilles connues', () => {
      expect(() => referentiel.pastille("J'aime le calme")).to.throw(
        "« J'aime le travail manuel »"
      )
    })
  })
})
