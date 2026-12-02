'use strict'

const NOM = 'actions_dates_index'

module.exports = {
  async up(queryInterface) {
    // Postgres parcourait cet index sur toute la table pour les gros portefeuilles (> 60 s).
    // Toutes les requêtes sur ces dates filtrent aussi par jeune, ou par date_echeance qui a
    // son propre index : il ne sert donc qu'à ce mauvais plan.
    await queryInterface.sequelize.query(
      `DROP INDEX CONCURRENTLY IF EXISTS ${NOM}`
    )
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `DROP INDEX CONCURRENTLY IF EXISTS ${NOM}`
    )
    await queryInterface.sequelize.query(
      `CREATE INDEX CONCURRENTLY ${NOM} ON action (date_fin_reelle, date_debut, date_echeance)`
    )
  }
}
