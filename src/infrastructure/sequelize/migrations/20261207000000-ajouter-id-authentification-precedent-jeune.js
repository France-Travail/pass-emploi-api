'use strict'

const NOM_INDEX = 'jeune_id_authentification_precedent_idx'

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('jeune', 'id_authentification_precedent', {
      type: Sequelize.STRING,
      allowNull: true
    })
    await queryInterface.sequelize.query(
      `DROP INDEX CONCURRENTLY IF EXISTS ${NOM_INDEX}`
    )
    await queryInterface.sequelize.query(
      `CREATE INDEX CONCURRENTLY ${NOM_INDEX} ON jeune (id_authentification_precedent) WHERE id_authentification_precedent IS NOT NULL`
    )
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      `DROP INDEX CONCURRENTLY IF EXISTS ${NOM_INDEX}`
    )
    await queryInterface.removeColumn('jeune', 'id_authentification_precedent')
  }
}
