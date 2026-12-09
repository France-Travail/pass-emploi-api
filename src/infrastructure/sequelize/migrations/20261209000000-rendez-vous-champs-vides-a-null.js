'use strict'

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(`
      UPDATE rendez_vous
      SET modalite = NULLIF(modalite, ''),
          adresse = NULLIF(adresse, ''),
          organisme = NULLIF(organisme, '')
      WHERE modalite = '' OR adresse = '' OR organisme = ''
    `)
  },

  async down() {}
}
