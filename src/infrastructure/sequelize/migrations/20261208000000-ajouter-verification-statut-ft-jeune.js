'use strict'

module.exports = {
  up: async (queryInterface, Sequelize) => {
    // Colonnes nullables ou avec défaut constant : ajout sans réécriture de la table.
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.addColumn(
        'jeune',
        'date_verification_statut_ft',
        { type: Sequelize.DATE, allowNull: true },
        { transaction }
      )
      await queryInterface.addColumn(
        'jeune',
        'date_echec_verification_statut_ft',
        { type: Sequelize.DATE, allowNull: true },
        { transaction }
      )
      await queryInterface.addColumn(
        'jeune',
        'statut_ft_a_reverifier',
        { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        { transaction }
      )
    })
  },

  down: async queryInterface => {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.removeColumn('jeune', 'statut_ft_a_reverifier', {
        transaction
      })
      await queryInterface.removeColumn(
        'jeune',
        'date_echec_verification_statut_ft',
        { transaction }
      )
      await queryInterface.removeColumn('jeune', 'date_verification_statut_ft', {
        transaction
      })
    })
  }
}
