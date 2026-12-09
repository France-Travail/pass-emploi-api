import { Client } from 'pg'
import { QueryTypes, Sequelize } from 'sequelize'
import { expect } from 'test/utils'
import { getDatabase } from 'test/utils/database-for-testing'
import { testConfig } from 'test/utils/test-config'

const FONCTIONS_DE_SUPERVISION = [
  'activite',
  'index_hygiene',
  'index_stats',
  'sessions_par_etat',
  'statements',
  'table_stats',
  'verrous'
]

const COLONNES_ATTENDUES: Record<string, string[]> = {
  statements: [
    'queryid text',
    'requete text',
    'calls bigint',
    'total_exec_time_ms double precision',
    'mean_exec_time_ms double precision',
    'stddev_exec_time_ms double precision',
    'rows bigint',
    'shared_blks_hit bigint',
    'shared_blks_read bigint',
    'classement text',
    'stats_reset text',
    'requetes_evincees bigint'
  ],
  index_stats: [
    'schema name',
    'table name',
    'index name',
    'idx_scan bigint',
    'idx_tup_read bigint',
    'idx_tup_fetch bigint',
    'taille_octets bigint',
    'taille_table_octets bigint',
    'lignes_table bigint',
    'contrainte boolean',
    'stats_reset text'
  ],
  table_stats: [
    'schema name',
    'table name',
    'seq_scan bigint',
    'seq_tup_read bigint',
    'idx_scan bigint',
    'n_live_tup bigint',
    'n_dead_tup bigint',
    'n_mod_since_analyze bigint',
    'n_tup_ins bigint',
    'n_tup_upd bigint',
    'n_tup_del bigint',
    'last_analyze text',
    'last_autoanalyze text',
    'last_vacuum text',
    'last_autovacuum text',
    'taille_octets bigint',
    'toast_n_live_tup bigint',
    'toast_n_dead_tup bigint',
    'toast_last_autovacuum text',
    'toast_taille_octets bigint',
    'stats_reset text'
  ],
  index_hygiene: [
    'schema name',
    'table name',
    'index name',
    'valide boolean',
    'doublon_de text',
    'index_de_la_table bigint',
    'taille_index_octets bigint',
    'taille_table_octets bigint',
    'taille_index_table_octets bigint'
  ],
  activite: [
    'plus_vieille_transaction_s bigint',
    'sessions_idle_in_transaction bigint',
    'sessions_en_attente_verrou bigint',
    'plus_longue_attente_verrou_s bigint'
  ],
  verrous: [
    'bloque_pid text',
    'bloqueur_pid text',
    'bloqueur_visible boolean',
    'attente_s bigint',
    'type_verrou text',
    'bloque_application text',
    'bloque_requete_id text',
    'bloque_modele text',
    'bloqueur_etat text',
    'bloqueur_application text',
    'bloqueur_transaction_s bigint',
    'bloqueur_requete_id text',
    'bloqueur_modele text'
  ],
  sessions_par_etat: ['etat text', 'nombre bigint']
}

describe('schéma supervision', () => {
  let sequelize: Sequelize

  before(() => {
    sequelize = getDatabase().sequelize
  })

  async function masquer(texte: string): Promise<string> {
    const [{ m }] = await sequelize.query<{ m: string }>(
      'select supervision.masquer_requete($1) as m',
      { bind: [texte], type: QueryTypes.SELECT }
    )
    return m
  }

  it('masque chaînes, nombres et dollar-quoting, garde $1 et identifiants', async () => {
    const cas: Array<[string, string]> = [
      [
        `select * from "jeune" where email = 'a@b.fr' and id = $1`,
        `select * from "jeune" where email = '?' and id = $1`
      ],
      [
        `where nom = 'l''ami' and age > 42 and t1.x = 3.5e2`,
        `where nom = '?' and age > ? and t1.x = ?`
      ],
      [`where x = E'a\\'b'`, `where x = E'?'`],
      [`do $f$ begin perform 1; end $f$`, `do $f$?$f$`],
      [`select "col_2" from t2 limit $12`, `select "col_2" from t2 limit $12`],
      [`select $f$ a $f$, 'secret', $f$ b $f$`, `select $f$?$f$, '?', $f$?$f$`],
      [`where nom like'a\\' and code = 'secret'`, `where nom like'?'`],
      [`select 'a$$', $$ b $$, 'secret'`, `select '?', $$?$$, '?'`],
      [
        `select 1 -- l'id du jeune\nwhere email = 'secret@x.fr'`,
        `select ? /*?*/\nwhere email = '?'`
      ],
      [`select 1 --x\r'a\nsecret'`, `select ? /*?*/\r'?'`],
      [`select 1 /* l'utilisateur */ , 'secret'`, `select ? /*?*/ , '?'`],
      [
        `select count(*) as "nombre d'actions" from action where statut = 'secret'`,
        `select count(*) as "nombre d'actions" from action where statut = '?'`
      ],
      [`select ' E\\'', 'secret'`, `select '?'`],
      [`select $a1$secret$a1$`, `select $a1$?$a1$`],
      [`select $é$secret$é$`, `select $é$?$é$`],
      [
        `limit 1_000_000 offset 0x1F2E + 0o17 + 0b101`,
        `limit ? offset ? + ? + ?`
      ],
      [`where nom = 'secr`, `where nom = '?'`],
      [`select $f$ secr`, `select $f$?`],
      [`select 1 /* secr`, `select ? /*?*/`],
      [`select /* a /* b */ secret */ 1`, `select /*?*/`],
      [`select "nom`, `select "nom`]
    ]

    for (const [entree, attendu] of cas) {
      expect(await masquer(entree)).to.equal(attendu)
    }
  })

  it('les fonctions se créent sans pg_stat_statements', async () => {
    // When
    const fonctions = await sequelize.query<{ proname: string }>(
      "select proname from pg_proc where pronamespace = 'supervision'::regnamespace order by proname",
      { type: QueryTypes.SELECT }
    )

    // Then
    expect(fonctions.map(({ proname }) => proname)).to.deep.equal([
      'activite',
      'index_hygiene',
      'index_stats',
      'masquer_requete',
      'sessions_par_etat',
      'statements',
      'table_stats',
      'verrous'
    ])
  })

  it("PUBLIC n'exécute aucune fonction de supervision", async () => {
    // When
    const executablesParPublic = await sequelize.query<{ fonction: string }>(
      `select oid::regprocedure::text as fonction from pg_proc
       where pronamespace = 'supervision'::regnamespace
         and has_function_privilege('public', oid, 'EXECUTE')`,
      { type: QueryTypes.SELECT }
    )

    // Then
    expect(executablesParPublic).to.deep.equal([])
  })

  it("chaque fonction renvoie les colonnes des requêtes de l'agent, dans l'ordre", async () => {
    for (const fonction of FONCTIONS_DE_SUPERVISION) {
      // When
      const colonnes = await sequelize.query<{ colonne: string }>(
        `select a.nom || ' ' || format_type(a.type, null) as colonne
         from pg_proc p,
           unnest(p.proargnames, p.proallargtypes::oid[], p.proargmodes::text[]) with ordinality as a(nom, type, mode, rang)
         where p.pronamespace = 'supervision'::regnamespace and p.proname = $1 and a.mode = 't'
         order by a.rang`,
        { bind: [fonction], type: QueryTypes.SELECT }
      )

      // Then
      expect(
        colonnes.map(({ colonne }) => colonne),
        fonction
      ).to.deep.equal(COLONNES_ATTENDUES[fonction])
    }
  })

  it("index_stats, table_stats, index_hygiene, activite, sessions_par_etat s'exécutent", async () => {
    for (const fonction of [
      'index_stats',
      'table_stats',
      'index_hygiene',
      'activite',
      'sessions_par_etat'
    ]) {
      await sequelize.query(`select * from supervision.${fonction}()`, {
        type: QueryTypes.SELECT
      })
    }
    const tables = await sequelize.query<{ table: string }>(
      `select "table" from supervision.table_stats() where "table" = 'jeune'`,
      { type: QueryTypes.SELECT }
    )
    expect(tables).to.deep.equal([{ table: 'jeune' }])
  })

  it('sessions_par_etat et activite comptent les sessions du propriétaire', async () => {
    // Given
    const { host, port, database, user, password } =
      testConfig().get('database')
    const autreSession = new Client({
      host,
      port: parseInt(port),
      database,
      user,
      password
    })
    await autreSession.connect()
    try {
      await autreSession.query('begin')
      await autreSession.query('select 1')

      // When
      const sessions = await sequelize.query<{ etat: string; nombre: string }>(
        'select etat, nombre from supervision.sessions_par_etat()',
        { type: QueryTypes.SELECT }
      )
      const [activite] = await sequelize.query<{
        sessions_idle_in_transaction: string
      }>('select sessions_idle_in_transaction from supervision.activite()', {
        type: QueryTypes.SELECT
      })

      // Then
      const idleInTransaction = sessions.find(
        ({ etat }) => etat === 'idle in transaction'
      )
      expect(Number(idleInTransaction?.nombre)).to.be.at.least(1)
      expect(Number(activite.sessions_idle_in_transaction)).to.be.at.least(1)
    } finally {
      await autreSession.end()
    }
  })

  it('toutes sont SECURITY DEFINER avec search_path fixé, sauf masquer_requete', async () => {
    // When
    const fonctions = await sequelize.query<{
      proname: string
      prosecdef: boolean
      proconfig: string[] | null
      provolatile: string
    }>(
      `select proname, prosecdef, proconfig, provolatile from pg_proc
       where pronamespace = 'supervision'::regnamespace order by proname`,
      { type: QueryTypes.SELECT }
    )

    // Then
    for (const fonction of fonctions) {
      if (fonction.proname === 'masquer_requete') {
        expect(fonction.prosecdef, fonction.proname).to.equal(false)
        expect(fonction.provolatile, fonction.proname).to.equal('i')
      } else {
        expect(fonction.prosecdef, fonction.proname).to.equal(true)
        expect(fonction.proconfig, fonction.proname).to.deep.equal([
          'search_path=pg_catalog, pg_temp'
        ])
      }
    }
  })
})
