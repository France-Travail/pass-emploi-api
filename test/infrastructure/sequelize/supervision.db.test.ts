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

  it("masque en moins d'une seconde un texte de 1 000 blocs dollar, sans rien laisser sortir", async () => {
    // Given
    const texte = Array.from(
      { length: 1000 },
      (_, i) => `$a$ secret${i} $a$`
    ).join(' ')

    // When
    const debut = Date.now()
    const masque = await masquer(texte)
    const duree = Date.now() - debut

    // Then
    expect(duree).to.be.below(1000)
    expect(masque).not.to.include('secret')
    expect(masque).to.match(/^\$a\$\?\$a\$( \$a\$\?\$a\$)*\?$/)
  })

  it('les fonctions se créent sans pg_stat_statements', async () => {
    // When
    const fonctions = await sequelize.query<{ proname: string }>(
      "select proname from pg_proc where pronamespace = 'supervision'::regnamespace and prokind = 'f' order by proname",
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
       where pronamespace = 'supervision'::regnamespace and prokind = 'f' order by proname`,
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

describe('droits du lecteur de supervision', () => {
  const LECTEUR = 'supervision_elastic'
  let sequelize: Sequelize
  let publicPouvaitCreerDansPublic: boolean

  async function lire<T extends object>(
    requete: string,
    bind: unknown[] = []
  ): Promise<T[]> {
    return sequelize.query<T>(requete, { bind, type: QueryTypes.SELECT })
  }

  async function restreindreLecteur(): Promise<void> {
    await sequelize.query('CALL supervision.restreindre_lecteur()')
  }

  async function droitsExplicitesDuLecteur(): Promise<string[]> {
    const droits = await lire<{ droit: string }>(
      `select c.oid::regclass::text || ' ' || a.privilege_type as droit
       from pg_class c, aclexplode(c.relacl) a
       where c.relnamespace in ('public'::regnamespace, 'sequelize'::regnamespace)
         and a.grantee = (select oid from pg_roles where rolname = $1)
       union all
       select 'défaut ' || d.defaclobjtype::text || ' ' || a.privilege_type
       from pg_default_acl d, aclexplode(d.defaclacl) a
       where a.grantee = (select oid from pg_roles where rolname = $1)`,
      [LECTEUR]
    )
    return droits.map(({ droit }) => droit)
  }

  async function createursDansPublic(): Promise<string[]> {
    const createurs = await lire<{ grantee: string }>(
      `select case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as grantee
       from pg_namespace n, aclexplode(n.nspacl) a
       where n.nspname = 'public' and a.privilege_type = 'CREATE'
         and (a.grantee = 0 or a.grantee = (select oid from pg_roles where rolname = $1))
       order by 1`,
      [LECTEUR]
    )
    return createurs.map(({ grantee }) => grantee)
  }

  async function nettoyer(): Promise<void> {
    await sequelize.query(
      `DROP TABLE IF EXISTS public.table_creee_apres_coup, sequelize.table_creee_apres_coup;
       DROP FUNCTION IF EXISTS supervision.fonction_creee_apres_coup()`
    )
    const [{ existe }] = await lire<{ existe: boolean }>(
      'select exists (select 1 from pg_roles where rolname = $1) as existe',
      [LECTEUR]
    )
    if (existe) {
      await sequelize.query(`DROP OWNED BY ${LECTEUR}`)
      await sequelize.query(`DROP ROLE ${LECTEUR}`)
    }
    if (publicPouvaitCreerDansPublic) {
      await sequelize.query('GRANT CREATE ON SCHEMA public TO PUBLIC')
    } else {
      await sequelize.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC')
    }
  }

  before(async () => {
    sequelize = getDatabase().sequelize
    publicPouvaitCreerDansPublic = (await createursDansPublic()).includes(
      'PUBLIC'
    )
    await nettoyer()
  })

  afterEach(nettoyer)

  async function creerLecteurCommeScalingo(): Promise<void> {
    await sequelize.query(`CREATE ROLE ${LECTEUR}`)
    await sequelize.query(
      `GRANT USAGE ON SCHEMA public, sequelize TO ${LECTEUR};
       GRANT SELECT ON ALL TABLES IN SCHEMA public, sequelize TO ${LECTEUR};
       GRANT SELECT ON ALL SEQUENCES IN SCHEMA public TO ${LECTEUR};
       ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO ${LECTEUR};
       ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON SEQUENCES TO ${LECTEUR};
       ALTER DEFAULT PRIVILEGES IN SCHEMA sequelize GRANT SELECT ON TABLES TO ${LECTEUR};
       ALTER DEFAULT PRIVILEGES GRANT SELECT ON TABLES TO ${LECTEUR};
       ALTER DEFAULT PRIVILEGES GRANT USAGE ON SEQUENCES TO ${LECTEUR};`
    )
  }

  it('ne fait rien sans lecteur', async () => {
    // When
    await restreindreLecteur()

    // Then
    expect(await createursDansPublic()).to.deep.equal(
      publicPouvaitCreerDansPublic ? ['PUBLIC'] : []
    )
  })

  it('retire la lecture des tables et donne les fonctions', async () => {
    // Given
    await creerLecteurCommeScalingo()
    await sequelize.query(
      `GRANT EXECUTE ON FUNCTION supervision.masquer_requete(text) TO ${LECTEUR}`
    )
    const [{ jeuneLisible }] = await lire<{ jeuneLisible: boolean }>(
      `select has_table_privilege($1, 'public.jeune', 'SELECT') as "jeuneLisible"`,
      [LECTEUR]
    )
    expect(jeuneLisible).to.equal(true)

    // When
    await restreindreLecteur()

    // Then
    expect(await droitsExplicitesDuLecteur()).to.deep.equal([])
    const [droits] = await lire<Record<string, boolean>>(
      `select
         has_table_privilege($1, 'public.jeune', 'SELECT') as jeune,
         has_table_privilege($1, 'sequelize.sequelize_meta', 'SELECT') as sequelize_meta,
         has_function_privilege($1, 'supervision.masquer_requete(text)', 'EXECUTE') as masquer_requete,
         has_function_privilege($1, 'supervision.restreindre_lecteur()', 'EXECUTE') as restreindre_lecteur,
         has_schema_privilege($1, 'supervision', 'USAGE') as schema_supervision`,
      [LECTEUR]
    )
    expect(droits).to.deep.equal({
      jeune: false,
      sequelize_meta: false,
      masquer_requete: false,
      restreindre_lecteur: false,
      schema_supervision: true
    })
    for (const fonction of FONCTIONS_DE_SUPERVISION) {
      const [{ executable }] = await lire<{ executable: boolean }>(
        "select has_function_privilege($1, $2, 'EXECUTE') as executable",
        [LECTEUR, `supervision.${fonction}()`]
      )
      expect(executable, fonction).to.equal(true)
    }
  })

  it('table créée après coup illisible', async () => {
    // Given
    await creerLecteurCommeScalingo()

    // When
    await restreindreLecteur()
    await sequelize.query(
      `CREATE TABLE public.table_creee_apres_coup (id serial);
       CREATE TABLE sequelize.table_creee_apres_coup (id int)`
    )

    // Then
    const [droits] = await lire<Record<string, boolean>>(
      `select
         has_table_privilege($1, 'public.table_creee_apres_coup', 'SELECT') as table_public,
         has_sequence_privilege($1, 'public.table_creee_apres_coup_id_seq', 'SELECT') as sequence_public,
         has_table_privilege($1, 'sequelize.table_creee_apres_coup', 'SELECT') as table_sequelize`,
      [LECTEUR]
    )
    expect(droits).to.deep.equal({
      table_public: false,
      sequence_public: false,
      table_sequelize: false
    })
  })

  it('retire CREATE sur public à PUBLIC et au lecteur', async () => {
    // Given
    await creerLecteurCommeScalingo()
    await sequelize.query(`GRANT CREATE ON SCHEMA public TO PUBLIC, ${LECTEUR}`)

    // When
    await restreindreLecteur()

    // Then
    expect(await createursDansPublic()).to.deep.equal([])
  })

  it('une fonction ajoutée après coup sans REVOKE reste inexécutable par le lecteur', async () => {
    // Given
    await creerLecteurCommeScalingo()
    await sequelize.query(
      "CREATE FUNCTION supervision.fonction_creee_apres_coup() RETURNS int LANGUAGE sql AS 'select 1'"
    )

    // When
    await restreindreLecteur()

    // Then
    const [{ executable }] = await lire<{ executable: boolean }>(
      "select has_function_privilege($1, 'supervision.fonction_creee_apres_coup()', 'EXECUTE') as executable",
      [LECTEUR]
    )
    expect(executable).to.equal(false)
  })

  it('rejouable', async () => {
    // Given
    await creerLecteurCommeScalingo()

    // When
    await restreindreLecteur()
    await restreindreLecteur()

    // Then
    expect(await droitsExplicitesDuLecteur()).to.deep.equal([])
    const [{ executable }] = await lire<{ executable: boolean }>(
      "select has_function_privilege($1, 'supervision.table_stats()', 'EXECUTE') as executable",
      [LECTEUR]
    )
    expect(executable).to.equal(true)
  })

  it("la procédure s'exécute avec les droits de l'appelant, pas de PUBLIC", async () => {
    // When
    const procedures = await lire<{
      proname: string
      prosecdef: boolean
      executableParPublic: boolean
    }>(
      `select proname, prosecdef, has_function_privilege('public', oid, 'EXECUTE') as "executableParPublic"
       from pg_proc where pronamespace = 'supervision'::regnamespace and prokind = 'p'`
    )

    // Then
    expect(procedures).to.deep.equal([
      {
        proname: 'restreindre_lecteur',
        prosecdef: false,
        executableParPublic: false
      }
    ])
  })
})
