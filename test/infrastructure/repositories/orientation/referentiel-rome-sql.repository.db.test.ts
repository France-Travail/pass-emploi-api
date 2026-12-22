import { DateTime } from 'luxon'
import { ReferentielRomeSqlRepository } from 'src/infrastructure/repositories/orientation/referentiel-rome-sql.repository.db'
import { ReferentielRomeCentreInteretSqlModel } from 'src/infrastructure/sequelize/models/referentiel-rome-centre-interet.sql-model'
import { ReferentielRomeFicheMetierCentreInteretSqlModel } from 'src/infrastructure/sequelize/models/referentiel-rome-fiche-metier-centre-interet.sql-model'
import { ReferentielRomeFicheMetierSqlModel } from 'src/infrastructure/sequelize/models/referentiel-rome-fiche-metier.sql-model'
import {
  unCentreInteretRomeDto,
  uneFicheMetierRomeDto
} from 'test/fixtures/sql-models/referentiel-rome.sql-model'
import { expect } from 'test/utils'
import {
  DatabaseForTesting,
  getDatabase
} from 'test/utils/database-for-testing'

describe('ReferentielRomeSqlRepository', () => {
  let database: DatabaseForTesting
  let repository: ReferentielRomeSqlRepository

  before(async () => {
    database = getDatabase()
  })

  beforeEach(async () => {
    await database.cleanPG()
    repository = new ReferentielRomeSqlRepository(database.sequelize)
    for (const code of ['1', '2', '3']) {
      await ReferentielRomeCentreInteretSqlModel.create(
        unCentreInteretRomeDto({ code })
      )
    }
  })

  async function creerFiche(
    args: Parameters<typeof uneFicheMetierRomeDto>[0],
    codesCentreInteret: string[]
  ): Promise<void> {
    const fiche = uneFicheMetierRomeDto(args)
    await ReferentielRomeFicheMetierSqlModel.create(fiche)
    for (const codeCentreInteret of codesCentreInteret) {
      await ReferentielRomeFicheMetierCentreInteretSqlModel.create({
        codeRome: fiche.codeRome,
        codeCentreInteret,
        principal: false
      })
    }
  }

  describe('trouverFichesActivesLiees', () => {
    it("agrège les codes demandés auxquels chaque fiche est liée, sans ceux qu'on n'a pas demandés", async () => {
      // Given
      const dateMaj = new Date('2026-12-20T03:30:00.000Z')
      await creerFiche({ codeRome: 'A1101', dateMaj }, ['1', '2', '3'])
      await creerFiche({ codeRome: 'B1101', dateMaj }, ['2'])

      // When
      const fiches = await repository.trouverFichesActivesLiees(['1', '2'])

      // Then
      expect(fiches).to.have.deep.members([
        {
          codeRome: 'A1101',
          dateMaj: DateTime.fromJSDate(dateMaj),
          codesCentreInteret: ['1', '2']
        },
        {
          codeRome: 'B1101',
          dateMaj: DateTime.fromJSDate(dateMaj),
          codesCentreInteret: ['2']
        }
      ])
    })

    it('exclut les fiches inactives', async () => {
      // Given
      await creerFiche({ codeRome: 'A1101', active: true }, ['1'])
      await creerFiche({ codeRome: 'B1101', active: false }, ['1'])

      // When
      const fiches = await repository.trouverFichesActivesLiees(['1'])

      // Then
      expect(fiches.map(fiche => fiche.codeRome)).to.deep.equal(['A1101'])
    })

    it('exclut les fiches liées à aucun des codes demandés ou à aucun code', async () => {
      // Given
      await creerFiche({ codeRome: 'A1101' }, ['1'])
      await creerFiche({ codeRome: 'B1101' }, ['3'])
      await creerFiche({ codeRome: 'C1101' }, [])

      // When
      const fiches = await repository.trouverFichesActivesLiees(['1', '2'])

      // Then
      expect(fiches.map(fiche => fiche.codeRome)).to.deep.equal(['A1101'])
    })

    it('ne cherche rien quand aucun code est demandé', async () => {
      // Given
      await creerFiche({ codeRome: 'A1101' }, ['1'])

      // When
      const fiches = await repository.trouverFichesActivesLiees([])

      // Then
      expect(fiches).to.deep.equal([])
    })
  })

  describe('recupererFiches', () => {
    it('retourne le contenu complet des fiches demandées', async () => {
      // Given
      const ficheDemandee = uneFicheMetierRomeDto({
        codeRome: 'A1101',
        libelle: 'Boulanger / Boulangère',
        definition: 'Prépare le pain.\nCuit le pain.',
        accesEmploi: 'Accessible avec un CAP.',
        contextesTravail: [
          { categorie: 'HORAIRE_ET_DUREE_TRAVAIL', libelle: 'Travail de nuit' }
        ]
      })
      await creerFiche(ficheDemandee, [])
      await creerFiche({ codeRome: 'B1101' }, [])

      // When
      const fiches = await repository.recupererFiches(['A1101'])

      // Then
      expect(fiches).to.deep.equal([
        {
          codeRome: 'A1101',
          libelle: 'Boulanger / Boulangère',
          definition: 'Prépare le pain.\nCuit le pain.',
          accesEmploi: 'Accessible avec un CAP.',
          contextesTravail: [
            {
              categorie: 'HORAIRE_ET_DUREE_TRAVAIL',
              libelle: 'Travail de nuit'
            }
          ]
        }
      ])
    })

    it('ne cherche rien quand aucun code est demandé', async () => {
      // Given
      await creerFiche({ codeRome: 'A1101' }, [])

      // When
      const fiches = await repository.recupererFiches([])

      // Then
      expect(fiches).to.deep.equal([])
    })
  })
})
