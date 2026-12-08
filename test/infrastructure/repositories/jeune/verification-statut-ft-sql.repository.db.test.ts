import { DateTime } from 'luxon'
import { Profil } from '../../../../src/domain/profil'
import { Core } from '../../../../src/domain/core'
import { VerificationStatutFTSqlRepository } from '../../../../src/infrastructure/repositories/jeune/verification-statut-ft-sql.repository.db'
import { ConseillerSqlModel } from '../../../../src/infrastructure/sequelize/models/conseiller.sql-model'
import { JeuneSqlModel } from '../../../../src/infrastructure/sequelize/models/jeune.sql-model'
import { unConseillerDto } from '../../../fixtures/sql-models/conseiller.sql-model'
import { unJeuneDto } from '../../../fixtures/sql-models/jeune.sql-model'
import { expect } from '../../../utils'
import { getDatabase } from '../../../utils/database-for-testing'

describe('VerificationStatutFTSqlRepository', () => {
  const maintenant = DateTime.fromISO('2026-12-08T10:00:00.000Z')
  let repository: VerificationStatutFTSqlRepository

  beforeEach(async () => {
    await getDatabase().cleanPG()
    repository = new VerificationStatutFTSqlRepository()
  })

  describe('get / getPourMiseAJour', () => {
    it('lit un jeune non accompagné jamais vérifié (colonnes par défaut)', async () => {
      // Given
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: 'jeune-ec',
          idAuthentification: 'sub-ec',
          idConseiller: undefined,
          structure: Core.Structure.FT_ESPACE_CANDIDAT,
          dispositif: Profil.Dispositif.ESPACE_CANDIDAT
        })
      )

      // When
      const parId = await repository.get('jeune-ec')
      const parSub = await repository.getPourMiseAJour('sub-ec')

      // Then
      const attendu = {
        idJeune: 'jeune-ec',
        structure: Profil.Structure.FRANCE_TRAVAIL,
        dispositif: Profil.Dispositif.ESPACE_CANDIDAT,
        aUnConseiller: false,
        dateVerification: undefined,
        dateEchec: undefined,
        aReverifier: false
      }
      expect(parId).to.deep.equal(attendu)
      expect(parSub).to.deep.equal(attendu)
    })

    it("indique qu'un jeune a un conseiller", async () => {
      // Given
      await ConseillerSqlModel.creer(unConseillerDto({ id: 'conseiller-ft' }))
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: 'jeune-cej',
          idConseiller: 'conseiller-ft',
          structure: Core.Structure.POLE_EMPLOI,
          dispositif: Profil.Dispositif.CEJ
        })
      )

      // When
      const verification = await repository.get('jeune-cej')

      // Then
      expect(verification?.aUnConseiller).to.be.true()
    })

    it('ne trouve pas un jeune inconnu', async () => {
      expect(await repository.get('inconnu')).to.be.undefined()
      expect(await repository.getPourMiseAJour('inconnu')).to.be.undefined()
    })
  })

  describe('save', () => {
    it('enregistre dispositif, dates et marqueur sans toucher au reste du jeune', async () => {
      // Given
      await JeuneSqlModel.creer(
        unJeuneDto({
          id: 'jeune-ec',
          idAuthentification: 'sub-ec',
          idConseiller: undefined,
          structure: Core.Structure.FT_ESPACE_CANDIDAT,
          dispositif: Profil.Dispositif.ESPACE_CANDIDAT,
          statutFTAReverifier: true
        })
      )

      // When
      await repository.save({
        idJeune: 'jeune-ec',
        structure: Profil.Structure.FRANCE_TRAVAIL,
        dispositif: Profil.Dispositif.DEMANDEUR_D_EMPLOI,
        aUnConseiller: false,
        dateVerification: maintenant,
        dateEchec: maintenant.minus({ days: 2 }),
        aReverifier: false
      })

      // Then
      const relu = await repository.get('jeune-ec')
      expect(relu?.dispositif).to.equal(Profil.Dispositif.DEMANDEUR_D_EMPLOI)
      expect(relu?.dateVerification?.toMillis()).to.equal(maintenant.toMillis())
      expect(relu?.dateEchec?.toMillis()).to.equal(
        maintenant.minus({ days: 2 }).toMillis()
      )
      expect(relu?.aReverifier).to.be.false()
      const jeuneSql = await JeuneSqlModel.findByPk('jeune-ec')
      expect(jeuneSql?.structure).to.equal(Profil.Structure.FRANCE_TRAVAIL)
      expect(jeuneSql?.idAuthentification).to.equal('sub-ec')
    })
  })
})
