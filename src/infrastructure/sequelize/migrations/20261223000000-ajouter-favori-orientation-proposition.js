'use strict'

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.addColumn(
        'orientation_proposition',
        'date_favori',
        { type: Sequelize.DATE, allowNull: true },
        { transaction }
      )
      await queryInterface.addIndex('orientation_proposition', ['code_rome'], {
        name: 'idx_orientation_proposition_code_rome_favori',
        where: { date_favori: { [Sequelize.Op.ne]: null } },
        transaction
      })
    })
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.removeIndex(
        'orientation_proposition',
        'idx_orientation_proposition_code_rome_favori',
        { transaction }
      )
      await queryInterface.removeColumn(
        'orientation_proposition',
        'date_favori',
        { transaction }
      )
    })
  }
}
