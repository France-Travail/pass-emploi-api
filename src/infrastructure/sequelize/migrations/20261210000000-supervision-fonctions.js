'use strict'

// Pourquoi ce schéma : l'Elastic Agent (pass-emploi-tools) suit les lenteurs de cette base dans Kibana. S'il se
// connectait avec l'utilisateur de l'app, Elastic détiendrait un mot de passe qui a tous les droits d'écriture et
// recevrait le texte brut des requêtes, données personnelles comprises. Il se connecte donc avec
// supervision_elastic, qui ne lit aucune table et n'appelle que les fonctions ci-dessous : statistiques des tables,
// index, requêtes et verrous, valeurs masquées. Scalingo réserve ces statistiques au superuser : les fonctions sont
// SECURITY DEFINER pour les lire avec les droits de l'app. Aucun code de l'app ne les appelle.
// Droits du lecteur : scripts/restreindre-lecteur-supervision.js.

const COMMANDES_UTILITAIRES = String.raw`'^\s*(copy|set|show|do|call|vacuum|analyze|create|alter|drop|truncate|grant|revoke|begin|start|commit|rollback|savepoint|release|reset|lock|refresh|cluster|reindex|discard|deallocate|prepare|execute|listen|notify|unlisten|checkpoint|explain|comment|security|declare|fetch|close|move|load)\M'`

// Les review apps et la restauration locale ne copient que public et sequelize : le schéma supervision y manque
// alors que cette migration est marquée jouée. IF NOT EXISTS et OR REPLACE partout permettent de rejouer ce SQL
// à la main ou depuis une migration future, que le schéma existe ou non.
// plpgsql : le corps n'est résolu qu'à l'appel, la migration passe là où pg_stat_statements est absente.
// SECURITY DEFINER : current_user y désigne le propriétaire (l'utilisateur de l'app), pas l'appelant.
// #variable_conflict use_column : les colonnes de sortie portent les noms des colonnes lues.
// masquer_requete lit le texte de gauche à droite en jetons, comme le lexer de PostgreSQL : un délimiteur
// à l'intérieur d'un autre jeton (apostrophe d'un commentaire ou d'un identifiant) n'ouvre rien. À chaque
// position, regexp_matches retient l'alternative la plus longue. Ce qui reste tel quel (mots, identifiants,
// ponctuation) forme un seul jeton : le coût suit le nombre de jetons, qui sans ce regroupement décuple
// (~60 ms par texte de 10 000 caractères au lieu de ~5). Le corps d'un $balise$ ne se découpe pas
// en jetons : on cherche la balise fermante, puis on relit la suite. Relire la suite à chaque balise rend le
// coût quadratique en nombre de balises (37 s pour 1 000 dans 10 000 caractères) : au-delà de 40 000
// caractères relus (~0,5 s au pire), le reste est masqué par ?. Un jeton non fermé (texte tronqué par
// pg_stat_statements) masque tout jusqu'à la fin. Un commentaire imbriqué masque aussi tout jusqu'à la fin,
// comme un antislash dans une chaîne ordinaire : selon standard_conforming_strings de la session qui l'a
// envoyée, il échappe ou non l'apostrophe suivante, et l'une des deux lectures ferait fuir la suite.
const SUPERVISION = String.raw`
CREATE SCHEMA IF NOT EXISTS supervision;

CREATE OR REPLACE FUNCTION supervision.masquer_requete(texte text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
STRICT
AS $corps$
DECLARE
  motif constant text := $re$(?x)
      (?:
          [A-Za-z_\u0080-\U0010ffff][A-Za-z0-9_$\u0080-\U0010ffff]*(?![A-Za-z0-9_$\u0080-\U0010ffff'])
        | "(?:[^"]|"")*"
        | \$\d+
        | \$(?![A-Za-z0-9_$\u0080-\U0010ffff])
        | -(?!-)
        | /(?!\*)
        | \.(?!\d)
        | [^-/"'$.0-9A-Za-z_\u0080-\U0010ffff]
      )+
    | [A-Za-z_\u0080-\U0010ffff][A-Za-z0-9_$\u0080-\U0010ffff]*(?=')
    | "(?:[^"]|"")*$
    | --[^\n\r]*
    | /\*(?:[^*/]|\*+[^*/]|/+[^*/])*(?:\*+/|[*/]*$|/+\*.*$)
    | [Ee]'(?:\\.|''|[^'\\])*(?:'|\\?$)
    | '(?:''|[^'\\])*(?:'|$|\\.*$)
    | \$(?:[A-Za-z_\u0080-\U0010ffff][A-Za-z0-9_\u0080-\U0010ffff]*)?\$
    | 0[xX][0-9A-Fa-f_]+
    | 0[oO][0-7_]+
    | 0[bB][01_]+
    | (?:\d[\d_]*(?:\.[\d_]*)?|\.\d[\d_]*)(?:[eE][+-]?\d[\d_]*)?
    | .
  $re$;
  resultat text := '';
  reste text := texte;
  masque text;
  balise text;
  position_balise int;
  fin_corps int;
  relecture_max constant int := 40000;
  relus int := 0;
BEGIN
  LOOP
    relus := relus + length(reste);
    WITH jetons AS (
      SELECT j[1] AS jeton, rang,
        sum(length(j[1])) OVER (ORDER BY rang) - length(j[1]) AS debut
      FROM regexp_matches(reste, motif, 'g') WITH ORDINALITY AS t(j, rang)
    ),
    premiere_balise AS (
      SELECT min(rang) AS rang FROM jetons WHERE jeton ~ '^\$(?:[A-Za-z_\u0080-\U0010ffff][A-Za-z0-9_\u0080-\U0010ffff]*)?\$$'
    )
    SELECT
      coalesce(string_agg(
        CASE
          WHEN j.jeton ~ '^(--|/\*)' THEN '/*?*/'
          WHEN j.jeton ~ '^[Ee]''' THEN 'E''?'''
          WHEN j.jeton ~ '^''' THEN '''?'''
          WHEN j.jeton ~ '^\.?\d' THEN '?'
          ELSE j.jeton
        END, '' ORDER BY j.rang) FILTER (WHERE b.rang IS NULL OR j.rang < b.rang), ''),
      max(j.jeton) FILTER (WHERE j.rang = b.rang),
      max(j.debut) FILTER (WHERE j.rang = b.rang)
    INTO masque, balise, position_balise
    FROM jetons j CROSS JOIN premiere_balise b;

    resultat := resultat || masque;
    EXIT WHEN balise IS NULL;
    reste := substr(reste, position_balise + length(balise) + 1);
    fin_corps := strpos(reste, balise);
    IF fin_corps = 0 THEN
      RETURN resultat || balise || '?';
    END IF;
    resultat := resultat || balise || '?' || balise;
    reste := substr(reste, fin_corps + length(balise));
    IF reste <> '' AND relus + length(reste) > relecture_max THEN
      RETURN resultat || '?';
    END IF;
  END LOOP;
  RETURN resultat;
END
$corps$;

CREATE OR REPLACE FUNCTION supervision.statements()
RETURNS TABLE (
  queryid text,
  requete text,
  calls bigint,
  total_exec_time_ms double precision,
  mean_exec_time_ms double precision,
  stddev_exec_time_ms double precision,
  rows bigint,
  shared_blks_hit bigint,
  shared_blks_read bigint,
  classement text,
  stats_reset text,
  requetes_evincees bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $corps$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  with miennes as (
    select * from public.pg_stat_statements
    where userid = (select oid from pg_roles where rolname = current_user)
      and dbid = (select oid from pg_database where datname = current_database())
      and toplevel
      -- Avant PostgreSQL 16, les commandes utilitaires gardent leurs valeurs en clair dans le texte.
      and query !~* ${COMMANDES_UTILITAIRES}
  ),
  par_temps as (select queryid from miennes order by total_exec_time desc limit 200),
  par_appels as (select queryid from miennes order by calls desc limit 200)
  select
    m.queryid::text as queryid,
    left(regexp_replace(supervision.masquer_requete(m.query), '\s+', ' ', 'g'), 10000) as requete,
    m.calls,
    round(m.total_exec_time::numeric, 3)::float8 as total_exec_time_ms,
    round(m.mean_exec_time::numeric, 3)::float8 as mean_exec_time_ms,
    round(m.stddev_exec_time::numeric, 3)::float8 as stddev_exec_time_ms,
    m.rows,
    m.shared_blks_hit,
    m.shared_blks_read,
    concat_ws(',',
      case when m.queryid in (select queryid from par_temps) then 'temps' end,
      case when m.queryid in (select queryid from par_appels) then 'appels' end) as classement,
    (select stats_reset from public.pg_stat_statements_info)::text as stats_reset,
    (select dealloc from public.pg_stat_statements_info) as requetes_evincees
  from miennes m
  where m.queryid in (select queryid from par_temps union select queryid from par_appels);
END
$corps$;

CREATE OR REPLACE FUNCTION supervision.index_stats()
RETURNS TABLE (
  schema name,
  "table" name,
  index name,
  idx_scan bigint,
  idx_tup_read bigint,
  idx_tup_fetch bigint,
  taille_octets bigint,
  taille_table_octets bigint,
  lignes_table bigint,
  contrainte boolean,
  stats_reset text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $corps$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  select
    s.schemaname as schema,
    s.relname as "table",
    s.indexrelname as index,
    s.idx_scan,
    s.idx_tup_read,
    s.idx_tup_fetch,
    pg_relation_size(s.indexrelid) as taille_octets,
    pg_table_size(s.relid) as taille_table_octets,
    (select t.n_live_tup from pg_stat_user_tables t where t.relid = s.relid) as lignes_table,
    (i.indisprimary or i.indisunique
      or exists (select 1 from pg_constraint c where c.conindid = s.indexrelid)) as contrainte,
    coalesce((select stats_reset from pg_stat_database where datname = current_database())::text, 'jamais') as stats_reset
  from pg_stat_user_indexes s
  join pg_index i on i.indexrelid = s.indexrelid
  where s.schemaname not in ('tiger', 'tiger_data', 'topology');
END
$corps$;

CREATE OR REPLACE FUNCTION supervision.table_stats()
RETURNS TABLE (
  schema name,
  "table" name,
  seq_scan bigint,
  seq_tup_read bigint,
  idx_scan bigint,
  n_live_tup bigint,
  n_dead_tup bigint,
  n_mod_since_analyze bigint,
  n_tup_ins bigint,
  n_tup_upd bigint,
  n_tup_del bigint,
  last_analyze text,
  last_autoanalyze text,
  last_vacuum text,
  last_autovacuum text,
  taille_octets bigint,
  toast_n_live_tup bigint,
  toast_n_dead_tup bigint,
  toast_last_autovacuum text,
  toast_taille_octets bigint,
  stats_reset text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $corps$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  select
    s.schemaname as schema,
    s.relname as "table",
    s.seq_scan,
    s.seq_tup_read,
    s.idx_scan,
    s.n_live_tup,
    s.n_dead_tup,
    s.n_mod_since_analyze,
    s.n_tup_ins,
    s.n_tup_upd,
    s.n_tup_del,
    coalesce(s.last_analyze::text, 'jamais') as last_analyze,
    coalesce(s.last_autoanalyze::text, 'jamais') as last_autoanalyze,
    coalesce(s.last_vacuum::text, 'jamais') as last_vacuum,
    coalesce(s.last_autovacuum::text, 'jamais') as last_autovacuum,
    pg_total_relation_size(s.relid) as taille_octets,
    coalesce(t.n_live_tup, 0) as toast_n_live_tup,
    coalesce(t.n_dead_tup, 0) as toast_n_dead_tup,
    coalesce(t.last_autovacuum::text, 'jamais') as toast_last_autovacuum,
    coalesce(pg_total_relation_size(t.relid), 0) as toast_taille_octets,
    coalesce((select stats_reset from pg_stat_database where datname = current_database())::text, 'jamais') as stats_reset
  from pg_stat_user_tables s
  join pg_class c on c.oid = s.relid
  -- pg_stat_user_tables exclut le schéma pg_toast : les lignes mortes d'un gros JSON réécrit n'apparaissent que par cette jointure
  left join pg_stat_all_tables t on t.relid = c.reltoastrelid
  where s.schemaname not in ('tiger', 'tiger_data', 'topology');
END
$corps$;

CREATE OR REPLACE FUNCTION supervision.index_hygiene()
RETURNS TABLE (
  schema name,
  "table" name,
  index name,
  valide boolean,
  doublon_de text,
  index_de_la_table bigint,
  taille_index_octets bigint,
  taille_table_octets bigint,
  taille_index_table_octets bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $corps$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  with index_de_l_app as (
    select
      n.nspname as schema,
      t.relname as "table",
      c.relname as index,
      i.indexrelid,
      i.indrelid,
      i.indisvalid and i.indisready as valide,
      i.indkey::text as colonnes,
      coalesce(pg_get_expr(i.indpred, i.indrelid), '') as predicat,
      coalesce(pg_get_expr(i.indexprs, i.indrelid), '') as expressions
    from pg_index i
    join pg_class c on c.oid = i.indexrelid
    join pg_class t on t.oid = i.indrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast', 'tiger', 'tiger_data', 'topology')
  )
  select
    a.schema,
    a."table",
    a.index,
    a.valide,
    coalesce((
      select string_agg(b.index, ',' order by b.index)
      from index_de_l_app b
      where b.indrelid = a.indrelid and b.indexrelid <> a.indexrelid
        and b.predicat = a.predicat and b.expressions = a.expressions
        and (b.colonnes = a.colonnes or b.colonnes like a.colonnes || ' %')
    ), '') as doublon_de,
    (select count(*) from index_de_l_app b where b.indrelid = a.indrelid) as index_de_la_table,
    pg_relation_size(a.indexrelid) as taille_index_octets,
    pg_table_size(a.indrelid) as taille_table_octets,
    pg_indexes_size(a.indrelid) as taille_index_table_octets
  from index_de_l_app a;
END
$corps$;

CREATE OR REPLACE FUNCTION supervision.activite()
RETURNS TABLE (
  plus_vieille_transaction_s bigint,
  sessions_idle_in_transaction bigint,
  sessions_en_attente_verrou bigint,
  plus_longue_attente_verrou_s bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $corps$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  select
    coalesce(round(extract(epoch from max(now() - xact_start)))::bigint, 0) as plus_vieille_transaction_s,
    count(*) filter (where state like 'idle in transaction%') as sessions_idle_in_transaction,
    count(*) filter (where wait_event_type = 'Lock') as sessions_en_attente_verrou,
    coalesce(round(extract(epoch from max(now() - state_change) filter (where wait_event_type = 'Lock')))::bigint, 0) as plus_longue_attente_verrou_s
  from pg_stat_activity
  where datname = current_database()
    and usename = current_user
    and pid <> pg_backend_pid();
END
$corps$;

CREATE OR REPLACE FUNCTION supervision.verrous()
RETURNS TABLE (
  bloque_pid text,
  bloqueur_pid text,
  bloqueur_visible boolean,
  attente_s bigint,
  type_verrou text,
  bloque_application text,
  bloque_requete_id text,
  bloque_modele text,
  bloqueur_etat text,
  bloqueur_application text,
  bloqueur_transaction_s bigint,
  bloqueur_requete_id text,
  bloqueur_modele text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $corps$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  with sessions as (
    select pid, query_id, state, wait_event_type, wait_event, application_name, xact_start, state_change
    from pg_stat_activity
    where datname = current_database()
      and usename = current_user
      and pid <> pg_backend_pid()
  ),
  attentes as (
    select s.*, unnest(pg_blocking_pids(s.pid)) as bloqueur
    from sessions s
    where s.wait_event_type = 'Lock'
  ),
  modeles as (
    select queryid,
      case
        -- Avant PostgreSQL 16, les commandes utilitaires gardent leurs valeurs en clair dans le texte.
        when bool_or(query ~* ${COMMANDES_UTILITAIRES})
          then upper(substring(min(query) from '^\s*(\w+)')) || ' (texte masqué)'
        else left(regexp_replace(supervision.masquer_requete(min(query)), '\s+', ' ', 'g'), 2000)
      end as modele
    from public.pg_stat_statements
    where userid = (select oid from pg_roles where rolname = current_user)
      and dbid = (select oid from pg_database where datname = current_database())
      and queryid in (select query_id from sessions)
    group by queryid
  )
  select
    a.pid::text as bloque_pid,
    a.bloqueur::text as bloqueur_pid,
    b.pid is not null as bloqueur_visible,
    coalesce(round(extract(epoch from now() - a.state_change)), 0)::bigint as attente_s,
    a.wait_event as type_verrou,
    a.application_name as bloque_application,
    a.query_id::text as bloque_requete_id,
    mb.modele as bloque_modele,
    b.state as bloqueur_etat,
    b.application_name as bloqueur_application,
    coalesce(round(extract(epoch from now() - b.xact_start)), 0)::bigint as bloqueur_transaction_s,
    b.query_id::text as bloqueur_requete_id,
    mk.modele as bloqueur_modele
  from attentes a
  left join sessions b on b.pid = a.bloqueur
  left join modeles mb on mb.queryid = a.query_id
  left join modeles mk on mk.queryid = b.query_id;
END
$corps$;

CREATE OR REPLACE FUNCTION supervision.sessions_par_etat()
RETURNS TABLE (
  etat text,
  nombre bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $corps$
#variable_conflict use_column
BEGIN
  RETURN QUERY
  select coalesce(nullif(state, ''), 'inconnu') as etat, count(*) as nombre
  from pg_stat_activity
  where datname = current_database()
    and usename = current_user
    and pid <> pg_backend_pid()
  group by 1;
END
$corps$;

REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA supervision FROM PUBLIC;
`

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.sequelize.query(SUPERVISION, { transaction })
    })
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      'DROP SCHEMA IF EXISTS supervision CASCADE'
    )
  }
}
