import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { DateTime } from 'luxon'
import { QueryTypes } from 'sequelize'
import { ChargerLesVuesMensuellesJobHandler } from '../../../../src/application/jobs/analytics/3bis-charger-les-vues-mensuelles.job'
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

interface UtilisateurMensuel {
  id_utilisateur: string
  type_utilisateur: string
  structure: string
  dispositif: string | null
  nb_ae: number
  nb_jours: number
  codes: string[]
}

interface AEMensuel {
  structure: string
  dispositif: string | null
  type_utilisateur: string
  code: string
  nb_ae: number
  nb_utilisateurs: number
}

describe('ChargerLesVuesMensuellesJobHandler', () => {
  let handler: ChargerLesVuesMensuellesJobHandler
  let suiviJobService: StubbedType<SuiviJob.Service>
  let dateService: StubbedClass<DateService>
  const premierDecembreA0h30AParis = DateTime.fromISO('2026-11-30T23:30:00Z')

  before(async () => {
    // La base analytics des jobs est la base de test
    process.env.DUMP_RESTORE_DB_TARGET =
      process.env.DATABASE_URL || 'postgresql://test:test@localhost:56432/test'

    const sandbox = createSandbox()
    suiviJobService = stubInterface(sandbox)
    dateService = stubClass(DateService)
    dateService.now.returns(premierDecembreA0h30AParis)
    handler = new ChargerLesVuesMensuellesJobHandler(
      suiviJobService,
      dateService
    )

    await getDatabase().sequelize.query(`
      CREATE TABLE evenement_engagement (
        id varchar, date_evenement timestamptz, categorie varchar, action varchar, nom varchar,
        id_utilisateur varchar, type_utilisateur varchar, structure varchar, dispositif varchar,
        code varchar, semaine date, jour date, agence varchar, departement varchar, region varchar
      );
      INSERT INTO evenement_engagement (id, date_evenement, id_utilisateur, type_utilisateur, structure, dispositif, code) VALUES
        ('1', '2026-10-31T22:30:00Z', 'jeune-milo', 'JEUNE', 'MILO', 'CEJ', 'ACTION_CREE'),
        ('2', '2026-10-31T23:30:00Z', 'jeune-milo', 'JEUNE', 'MILO', 'CEJ', 'MESSAGE_ENVOYE'),
        ('3', '2026-11-15T10:00:00Z', 'jeune-milo', 'JEUNE', 'MILO', 'CEJ', 'ACTION_CREE'),
        ('4', '2026-11-15T22:30:00Z', 'jeune-milo', 'JEUNE', 'MILO', 'CEJ', 'ACTION_CREE'),
        ('5', '2026-11-15T23:30:00Z', 'jeune-milo', 'JEUNE', 'MILO', 'CEJ', 'ACTION_CREE'),
        ('6', '2026-11-30T23:30:00Z', 'jeune-milo', 'JEUNE', 'MILO', 'CEJ', 'RDV_CONSULTE'),
        ('7', '2026-11-20T09:00:00Z', 'jeune-ft', 'JEUNE', 'FRANCE_TRAVAIL', 'CEJ', 'ACTION_CREE'),
        ('8', '2026-11-05T09:00:00Z', 'conseiller-milo', 'CONSEILLER', 'MILO', NULL, 'MESSAGE_ENVOYE'),
        ('9', '2026-11-03T09:00:00Z', 'jeune-change-de-dispositif', 'JEUNE', 'MILO', 'PACEA', 'ACTION_CREE'),
        ('10', '2026-11-25T09:00:00Z', 'jeune-change-de-dispositif', 'JEUNE', 'MILO', 'CEJ', 'ACTION_CREE'),
        ('11', '2026-11-20T09:00:00Z', 'jeune-sans-structure', 'JEUNE', NULL, NULL, 'ACTION_CREE'),
        ('12', '2026-11-20T09:00:00Z', 'jeune-pass-emploi', 'JEUNE', 'PASS_EMPLOI', NULL, 'ACTION_CREE');
    `)
  })

  after(async () => {
    const { sequelize } = getDatabase()
    for (const table of TABLES) {
      await sequelize.query(`DROP TABLE IF EXISTS ${table};`)
    }
  })

  describe("quand le mois précédent n'est pas encore chargé", () => {
    let suiviJob: SuiviJob

    before(async () => {
      // When
      suiviJob = await handler.handle()
    })

    it("charge le mois précédent à l'heure de Paris : novembre, le 1er décembre à 0h30", () => {
      // Then
      expect(suiviJob.succes).to.equal(true)
      expect(suiviJob.jobType).to.equal(
        Planificateur.JobType.CHARGER_LES_VUES_MENSUELLES_ANALYTICS
      )
      expect(suiviJob.resultat).to.deep.equal({
        mois: '2026-11-01',
        dejaCharge: false,
        nbLignesUtilisateurs: 5,
        nbLignesAE: 5
      })
    })

    it("compte en novembre l'événement du 31 octobre à 23h30 UTC (0h30 à Paris), pas celui du 30 novembre à 23h30 UTC (décembre à Paris)", async () => {
      // Then
      const [jeuneMilo] = (await utilisateursDuMois('2026-11-01')).filter(
        ({ id_utilisateur }) => id_utilisateur === 'jeune-milo'
      )
      expect(jeuneMilo.codes).to.deep.equal(['ACTION_CREE', 'MESSAGE_ENVOYE'])
      expect(jeuneMilo.nb_ae).to.equal(4)
    })

    it("compte par utilisateur les événements, les jours distincts à l'heure de Paris et les codes distincts triés", async () => {
      // Then
      expect(await utilisateursDuMois('2026-11-01')).to.deep.equal([
        {
          id_utilisateur: 'conseiller-milo',
          type_utilisateur: 'CONSEILLER',
          structure: 'MILO',
          dispositif: null,
          nb_ae: 1,
          nb_jours: 1,
          codes: ['MESSAGE_ENVOYE']
        },
        {
          id_utilisateur: 'jeune-change-de-dispositif',
          type_utilisateur: 'JEUNE',
          structure: 'MILO',
          dispositif: 'CEJ',
          nb_ae: 1,
          nb_jours: 1,
          codes: ['ACTION_CREE']
        },
        {
          id_utilisateur: 'jeune-change-de-dispositif',
          type_utilisateur: 'JEUNE',
          structure: 'MILO',
          dispositif: 'PACEA',
          nb_ae: 1,
          nb_jours: 1,
          codes: ['ACTION_CREE']
        },
        {
          id_utilisateur: 'jeune-ft',
          type_utilisateur: 'JEUNE',
          structure: 'FRANCE_TRAVAIL',
          dispositif: 'CEJ',
          nb_ae: 1,
          nb_jours: 1,
          codes: ['ACTION_CREE']
        },
        {
          id_utilisateur: 'jeune-milo',
          type_utilisateur: 'JEUNE',
          structure: 'MILO',
          dispositif: 'CEJ',
          nb_ae: 4,
          nb_jours: 3,
          codes: ['ACTION_CREE', 'MESSAGE_ENVOYE']
        }
      ])
    })

    it('donne une ligne par structure et dispositif : un jeune qui change de dispositif dans le mois en a deux', async () => {
      // Then
      const lignes = (await utilisateursDuMois('2026-11-01')).filter(
        ({ id_utilisateur }) => id_utilisateur === 'jeune-change-de-dispositif'
      )
      expect(lignes.map(({ dispositif }) => dispositif)).to.deep.equal([
        'CEJ',
        'PACEA'
      ])
    })

    it('ignore les événements sans structure ou de la structure PASS_EMPLOI', async () => {
      // Then
      const idsUtilisateurs = (await utilisateursDuMois('2026-11-01')).map(
        ({ id_utilisateur }) => id_utilisateur
      )
      expect(idsUtilisateurs).not.to.include('jeune-sans-structure')
      expect(idsUtilisateurs).not.to.include('jeune-pass-emploi')
    })

    it('compte par code les événements et les utilisateurs distincts', async () => {
      // Then
      expect(await aeDuMois('2026-11-01')).to.deep.equal([
        {
          structure: 'FRANCE_TRAVAIL',
          dispositif: 'CEJ',
          type_utilisateur: 'JEUNE',
          code: 'ACTION_CREE',
          nb_ae: 1,
          nb_utilisateurs: 1
        },
        {
          structure: 'MILO',
          dispositif: 'CEJ',
          type_utilisateur: 'JEUNE',
          code: 'ACTION_CREE',
          nb_ae: 4,
          nb_utilisateurs: 2
        },
        {
          structure: 'MILO',
          dispositif: 'CEJ',
          type_utilisateur: 'JEUNE',
          code: 'MESSAGE_ENVOYE',
          nb_ae: 1,
          nb_utilisateurs: 1
        },
        {
          structure: 'MILO',
          dispositif: 'PACEA',
          type_utilisateur: 'JEUNE',
          code: 'ACTION_CREE',
          nb_ae: 1,
          nb_utilisateurs: 1
        },
        {
          structure: 'MILO',
          dispositif: null,
          type_utilisateur: 'CONSEILLER',
          code: 'MESSAGE_ENVOYE',
          nb_ae: 1,
          nb_utilisateurs: 1
        }
      ])
    })
  })

  describe('quand le mois précédent est déjà chargé', () => {
    let suiviJob: SuiviJob

    before(async () => {
      // Given
      await getDatabase().sequelize.query(`
        INSERT INTO evenement_engagement (id, date_evenement, id_utilisateur, type_utilisateur, structure, dispositif, code)
        VALUES ('13', '2026-11-10T09:00:00Z', 'jeune-charge-apres-le-calcul', 'JEUNE', 'MILO', 'CEJ', 'ACTION_CREE');
      `)

      // When
      suiviJob = await handler.handle()
    })

    it('ne recalcule pas le mois et ne duplique aucune ligne', async () => {
      // Then
      expect(suiviJob.succes).to.equal(true)
      expect(suiviJob.resultat).to.deep.equal({
        mois: '2026-11-01',
        dejaCharge: true
      })
      expect(
        (await utilisateursDuMois('2026-11-01')).map(
          ({ id_utilisateur }) => id_utilisateur
        )
      ).to.deep.equal([
        'conseiller-milo',
        'jeune-change-de-dispositif',
        'jeune-change-de-dispositif',
        'jeune-ft',
        'jeune-milo'
      ])
      expect(await aeDuMois('2026-11-01')).to.have.length(5)
    })
  })
})

async function utilisateursDuMois(mois: string): Promise<UtilisateurMensuel[]> {
  return getDatabase().sequelize.query(
    `SELECT id_utilisateur, type_utilisateur, structure, dispositif, nb_ae, nb_jours, codes
     FROM analytics_utilisateurs_mensuels
     WHERE mois = '${mois}'
     ORDER BY id_utilisateur, dispositif`,
    { type: QueryTypes.SELECT }
  )
}

async function aeDuMois(mois: string): Promise<AEMensuel[]> {
  return getDatabase().sequelize.query(
    `SELECT structure, dispositif, type_utilisateur, code, nb_ae, nb_utilisateurs
     FROM analytics_ae_mensuels
     WHERE mois = '${mois}'
     ORDER BY structure, dispositif, type_utilisateur, code`,
    { type: QueryTypes.SELECT }
  )
}
