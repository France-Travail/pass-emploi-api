'use strict'

// Le rôle supervision_elastic est créé par l'API de bases de données de Scalingo, qui lui donne la lecture
// de toutes les tables de public (GRANT direct et privilèges par défaut de l'utilisateur de l'app).
// Les review apps ne restaurent que public et sequelize : le schéma ou les fonctions peuvent manquer,
// d'où IF NOT EXISTS et des GRANT limités aux fonctions présentes.
// Un rôle qui crée dans public pourrait y poser une vue pg_stat_statements, lue ensuite par les fonctions
// SECURITY DEFINER là où l'extension manque. PUBLIC garde CREATE sur public dans une base montée depuis
// PostgreSQL 14 ou avant ; seul le propriétaire du schéma (ou un membre de son rôle) peut le retirer.
// Une fonction créée plus tard dans supervision reçoit EXECUTE pour PUBLIC : le rejeu le retire, pour que
// le lecteur n'exécute jamais que les sept fonctions de supervision.
const DROITS_DU_LECTEUR = String.raw`
CREATE SCHEMA IF NOT EXISTS supervision;

CREATE OR REPLACE PROCEDURE supervision.restreindre_lecteur()
LANGUAGE plpgsql
SET search_path = pg_catalog, pg_temp
AS $corps$
DECLARE
  lecteur constant name := 'supervision_elastic';
  schema_de_l_app name;
  fonction regprocedure;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = lecteur) THEN
    RETURN;
  END IF;

  FOR schema_de_l_app IN SELECT nspname FROM pg_namespace WHERE nspname IN ('public', 'sequelize') LOOP
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM %I', schema_de_l_app, lecteur);
    EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA %I FROM %I', schema_de_l_app, lecteur);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON TABLES FROM %I', schema_de_l_app, lecteur);
    EXECUTE format('ALTER DEFAULT PRIVILEGES IN SCHEMA %I REVOKE ALL ON SEQUENCES FROM %I', schema_de_l_app, lecteur);
  END LOOP;
  EXECUTE format('ALTER DEFAULT PRIVILEGES REVOKE ALL ON TABLES FROM %I', lecteur);
  EXECUTE format('ALTER DEFAULT PRIVILEGES REVOKE ALL ON SEQUENCES FROM %I', lecteur);

  IF EXISTS (
    SELECT 1
    FROM pg_namespace n, aclexplode(n.nspacl) a
    WHERE n.nspname = 'public'
      AND a.privilege_type = 'CREATE'
      AND (a.grantee = 0 OR a.grantee = (SELECT oid FROM pg_roles WHERE rolname = lecteur))
      AND pg_has_role(current_user, n.nspowner, 'MEMBER')
  ) THEN
    EXECUTE format('REVOKE CREATE ON SCHEMA public FROM PUBLIC, %I', lecteur);
  END IF;

  EXECUTE format('REVOKE ALL ON ALL ROUTINES IN SCHEMA supervision FROM PUBLIC, %I', lecteur);
  EXECUTE format('GRANT USAGE ON SCHEMA supervision TO %I', lecteur);
  FOR fonction IN
    SELECT oid::regprocedure FROM pg_proc
    WHERE pronamespace = 'supervision'::regnamespace
      AND prokind = 'f'
      AND pronargs = 0
      AND proname IN ('statements', 'index_stats', 'table_stats', 'index_hygiene', 'activite', 'verrous', 'sessions_par_etat')
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO %I', fonction, lecteur);
  END LOOP;
END
$corps$;

REVOKE EXECUTE ON PROCEDURE supervision.restreindre_lecteur() FROM PUBLIC;
`

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.sequelize.query(DROITS_DU_LECTEUR, { transaction })
    })
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      'DROP PROCEDURE IF EXISTS supervision.restreindre_lecteur()'
    )
  }
}
