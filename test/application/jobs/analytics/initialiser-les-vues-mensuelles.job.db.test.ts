import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { DateTime } from 'luxon'
import { QueryTypes } from 'sequelize'
import { InitialiserLesVuesMensuellesJobHandler } from '../../../../src/application/jobs/analytics/initialiser-les-vues-mensuelles.job'
import { migrate } from '../../../../src/application/jobs/analytics/vues/3-0-migrate-schema'
import { Planificateur } from '../../../../src/domain/planificateur'
import { SuiviJob } from '../../../../src/domain/suivi-job'
import { DateService } from '../../../../src/utils/date-service'
import { createSandbox, expect, StubbedClass, stubClass } from '../../../utils'
import { getDatabase } from '../../../utils/database-for-testing'

const TABLES = [
  'evenement_engagement',
  'analytics_fonctionnalites',
  'analytics_fonctionnalites_demarches_ia',
  'analytics_fonctionnalites_migration',
  'analytics_engagement',
  'analytics_engagement_national',
  'analytics_utilisateurs_mensuels',
  'analytics_ae_mensuels'
]

describe('InitialiserLesVuesMensuellesJobHandler', () => {
  let handler: InitialiserLesVuesMensuellesJobHandler
  let suiviJobService: StubbedType<SuiviJob.Service>
  let dateService: StubbedClass<DateService>
  const maintenant = DateTime.fromISO('2027-01-10T08:00:00Z')

  before(async () => {
    // La base analytics des jobs est la base de test
    process.env.DUMP_RESTORE_DB_TARGET =
      process.env.DATABASE_URL || 'postgresql://test:test@localhost:56432/test'

    const sandbox = createSandbox()
    suiviJobService = stubInterface(sandbox)
    dateService = stubClass(DateService)
    dateService.now.returns(maintenant)
    handler = new InitialiserLesVuesMensuellesJobHandler(
      suiviJobService,
      dateService
    )

    const { sequelize } = getDatabase()
    await sequelize.query(`
      CREATE TABLE evenement_engagement (
        id varchar, date_evenement timestamptz, categorie varchar, action varchar, nom varchar,
        id_utilisateur varchar, type_utilisateur varchar, structure varchar, dispositif varchar,
        code varchar, semaine date, jour date, agence varchar, departement varchar, region varchar
      );
      INSERT INTO evenement_engagement (id, date_evenement, id_utilisateur, type_utilisateur, structure, dispositif, code) VALUES
        ('1', '2024-12-31T22:30:00Z', 'jeune', 'JEUNE', 'MILO', 'CEJ', 'ACTION_CREE'),
        ('2', '2024-12-31T23:30:00Z', 'jeune', 'JEUNE', 'MILO', 'CEJ', 'MESSAGE_ENVOYE'),
        ('3', '2026-11-15T10:00:00Z', 'jeune', 'JEUNE', 'MILO', 'CEJ', 'ACTION_CREE'),
        ('4', '2026-11-30T23:30:00Z', 'jeune', 'JEUNE', 'MILO', 'CEJ', 'RDV_CONSULTE'),
        ('5', '2027-01-05T10:00:00Z', 'jeune', 'JEUNE', 'MILO', 'CEJ', 'ACTION_CREE');
    `)

    await migrate(sequelize)
    await sequelize.query(`
      INSERT INTO analytics_utilisateurs_mensuels (mois, id_utilisateur, type_utilisateur, structure, dispositif, nb_ae, nb_jours, codes)
      VALUES ('2026-11-01', 'utilisateur-perime', 'JEUNE', 'MILO', 'CEJ', 9, 9, '{CODE_PERIME}');
      INSERT INTO analytics_ae_mensuels (mois, structure, dispositif, type_utilisateur, code, nb_ae, nb_utilisateurs)
      VALUES ('2026-11-01', 'MILO', 'CEJ', 'JEUNE', 'CODE_PERIME', 9, 9);
    `)
  })

  after(async () => {
    const { sequelize } = getDatabase()
    for (const table of TABLES) {
      await sequelize.query(`DROP TABLE IF EXISTS ${table};`)
    }
  })

  describe('handle', () => {
    let suiviJob: SuiviJob

    before(async () => {
      // When
      suiviJob = await handler.handle()
    })

    it('recalcule chaque mois complet, de janvier 2025 au mois précédent', async () => {
      // Then
      expect(suiviJob.succes).to.equal(true)
      expect(suiviJob.jobType).to.equal(
        Planificateur.JobType.INITIALISER_LES_VUES_MENSUELLES
      )
      expect(suiviJob.resultat).to.deep.equal({
        premierMois: '2025-01-01',
        dernierMois: '2026-12-01',
        nbMois: 24
      })
      expect(await moisCharges()).to.deep.equal([
        '2025-01-01',
        '2026-11-01',
        '2026-12-01'
      ])
    })

    it("compte en janvier 2025 l'événement du 31 décembre 2024 à 23h30 UTC, 0h30 à Paris", async () => {
      // Then
      expect(await codesDuMois('2025-01-01')).to.deep.equal([
        ['MESSAGE_ENVOYE']
      ])
    })

    it("compte en décembre l'événement du 30 novembre à 23h30 UTC, 0h30 à Paris", async () => {
      // Then
      expect(await codesDuMois('2026-12-01')).to.deep.equal([['RDV_CONSULTE']])
    })

    it('remplace les lignes déjà présentes du mois', async () => {
      // Then
      expect(await codesDuMois('2026-11-01')).to.deep.equal([['ACTION_CREE']])
      const codesAE = await getDatabase().sequelize.query<{ code: string }>(
        `SELECT code FROM analytics_ae_mensuels WHERE mois = '2026-11-01'`,
        { type: QueryTypes.SELECT }
      )
      expect(codesAE).to.deep.equal([{ code: 'ACTION_CREE' }])
    })
  })
})

async function moisCharges(): Promise<string[]> {
  const lignes = await getDatabase().sequelize.query<{ mois: string }>(
    `SELECT DISTINCT mois::text AS mois FROM analytics_ae_mensuels ORDER BY mois`,
    { type: QueryTypes.SELECT }
  )
  return lignes.map(({ mois }) => mois)
}

async function codesDuMois(mois: string): Promise<string[][]> {
  const lignes = await getDatabase().sequelize.query<{ codes: string[] }>(
    `SELECT codes FROM analytics_utilisateurs_mensuels WHERE mois = '${mois}' ORDER BY id_utilisateur`,
    { type: QueryTypes.SELECT }
  )
  return lignes.map(({ codes }) => codes)
}
