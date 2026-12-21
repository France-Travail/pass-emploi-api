import {
  versCentresInteret,
  versFicheMetier,
  versLiensCentresInteret
} from 'src/application/jobs/mappers/referentiel-rome-fiche-metier.mapper'
import { FicheMetierRomeDto } from 'src/infrastructure/clients/dto/pole-emploi.dto'
import { expect } from 'test/utils'

describe('referentiel-rome-fiche-metier.mapper', () => {
  const maintenant = new Date('2026-12-20T03:30:00.000Z')

  function uneFicheDto(
    args: Partial<FicheMetierRomeDto> = {}
  ): FicheMetierRomeDto {
    return {
      code: 'A1101',
      libelle: "Conducteur / Conductrice d'engins agricoles",
      definition: 'Réalise des travaux agricoles mécanisés.',
      accesEmploi: 'Cet emploi est accessible sans diplôme particulier.',
      riasecMajeur: 'R',
      obsolete: false,
      centresInteretsLies: [
        {
          principal: true,
          centreInteret: {
            code: '9',
            libelle: "J'aime être au contact de la nature"
          }
        },
        {
          principal: false,
          centreInteret: { code: '13', libelle: "J'aime l'activité physique" }
        }
      ],
      contextesTravail: [
        { categorie: 'CONDITIONS_TRAVAIL', libelle: 'En extérieur' }
      ],
      ...args
    }
  }

  describe('versFicheMetier', () => {
    it('recopie les champs de la fiche', () => {
      // When
      const fiche = versFicheMetier(uneFicheDto(), maintenant)

      // Then
      expect(fiche).to.deep.equal({
        codeRome: 'A1101',
        libelle: "Conducteur / Conductrice d'engins agricoles",
        definition: 'Réalise des travaux agricoles mécanisés.',
        accesEmploi: 'Cet emploi est accessible sans diplôme particulier.',
        riasecMajeur: 'R',
        contextesTravail: [
          { categorie: 'CONDITIONS_TRAVAIL', libelle: 'En extérieur' }
        ],
        obsolete: false,
        active: true,
        dateMaj: maintenant
      })
    })

    it('remplace les \\n littéraux par de vrais retours à la ligne', () => {
      // Given
      const dto = uneFicheDto({
        definition: 'Réalise des travaux. \\nAménage les terrains.',
        accesEmploi: 'Sans diplôme.\\nCAPA apprécié.'
      })

      // When
      const fiche = versFicheMetier(dto, maintenant)

      // Then
      expect(fiche.definition).to.equal(
        'Réalise des travaux. \nAménage les terrains.'
      )
      expect(fiche.accesEmploi).to.equal('Sans diplôme.\nCAPA apprécié.')
    })

    it('met à null les champs absents et à vide les contextes', () => {
      // Given
      const dto = uneFicheDto({
        definition: undefined,
        accesEmploi: undefined,
        riasecMajeur: undefined,
        contextesTravail: undefined
      })

      // When
      const fiche = versFicheMetier(dto, maintenant)

      // Then
      expect(fiche.definition).to.be.null()
      expect(fiche.accesEmploi).to.be.null()
      expect(fiche.riasecMajeur).to.be.null()
      expect(fiche.contextesTravail).to.deep.equal([])
    })

    it('déduit active de obsolete', () => {
      // When
      const fiche = versFicheMetier(uneFicheDto({ obsolete: true }), maintenant)

      // Then
      expect(fiche.obsolete).to.be.true()
      expect(fiche.active).to.be.false()
    })
  })

  describe('versCentresInteret', () => {
    it("liste une seule fois chaque centre d'intérêt cité par plusieurs fiches", () => {
      // Given
      const fiches = [
        uneFicheDto({ code: 'A1101' }),
        uneFicheDto({
          code: 'A1201',
          centresInteretsLies: [
            {
              principal: true,
              centreInteret: {
                code: '13',
                libelle: "J'aime l'activité physique"
              }
            }
          ]
        })
      ]

      // When
      const centres = versCentresInteret(fiches, maintenant)

      // Then
      expect(centres).to.deep.equal([
        {
          code: '9',
          libelle: "J'aime être au contact de la nature",
          dateMaj: maintenant
        },
        {
          code: '13',
          libelle: "J'aime l'activité physique",
          dateMaj: maintenant
        }
      ])
    })

    it("renvoie une liste vide pour une fiche sans centre d'intérêt", () => {
      // When
      const centres = versCentresInteret(
        [uneFicheDto({ centresInteretsLies: undefined })],
        maintenant
      )

      // Then
      expect(centres).to.deep.equal([])
    })
  })

  describe('versLiensCentresInteret', () => {
    it("relie la fiche à ses centres d'intérêt avec leur caractère principal", () => {
      // When
      const liens = versLiensCentresInteret(uneFicheDto())

      // Then
      expect(liens).to.deep.equal([
        { codeRome: 'A1101', codeCentreInteret: '9', principal: true },
        { codeRome: 'A1101', codeCentreInteret: '13', principal: false }
      ])
    })

    it("ne garde qu'un lien par centre d'intérêt, principal s'il l'est au moins une fois", () => {
      // Given
      const nature = {
        code: '9',
        libelle: "J'aime être au contact de la nature"
      }

      // When
      const liens = versLiensCentresInteret(
        uneFicheDto({
          centresInteretsLies: [
            { principal: false, centreInteret: nature },
            { principal: true, centreInteret: nature },
            { principal: false, centreInteret: nature }
          ]
        })
      )

      // Then
      expect(liens).to.deep.equal([
        { codeRome: 'A1101', codeCentreInteret: '9', principal: true }
      ])
    })

    it("renvoie une liste vide quand la fiche n'a pas de centre d'intérêt", () => {
      // When
      const liens = versLiensCentresInteret(
        uneFicheDto({ centresInteretsLies: undefined })
      )

      // Then
      expect(liens).to.deep.equal([])
    })
  })
})
