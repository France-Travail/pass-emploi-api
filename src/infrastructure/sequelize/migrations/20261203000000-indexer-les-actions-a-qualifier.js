'use strict'

const NOM = 'action_a_qualifier_idx'

module.exports = {
  async up(queryInterface) {
    // CONCURRENTLY : ne bloque pas les écritures, mais interdit toute transaction autour.
    // DROP préalable : une création interrompue laisse un index invalide ; la migration se rejoue telle quelle.
    // Index partiel : seules les actions à qualifier y entrent, ce qui évite de relire toutes
    // les actions du portefeuille pour en garder quelques-unes. Le WHERE doit rester identique
    // au filtre de la requête, sinon Postgres ne s'en sert pas.
    await queryInterface.sequelize.query(
      `DROP INDEX CONCURRENTLY IF EXISTS ${NOM}`
    )
    await queryInterface.sequelize.query(
      `CREATE INDEX CONCURRENTLY ${NOM} ON action (id_jeune, date_fin_reelle) WHERE statut = 'done' AND qualification_heures IS NULL`
    )
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `DROP INDEX CONCURRENTLY IF EXISTS ${NOM}`
    )
  }
}
