'use strict'

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.addColumn(
        'jeune',
        'cree_sans_conseiller',
        { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        { transaction }
      )
      // Rattrapage : un jeune créé au login FT Connect sans conseiller a sa
      // première connexion à l'instant de sa création ; un jeune créé par un
      // conseiller se connecte plus tard. La reprise en accompagnement ne
      // touche à aucune des deux dates.
      await queryInterface.sequelize.query(
        `UPDATE jeune
         SET cree_sans_conseiller = true
         WHERE structure = 'FRANCE_TRAVAIL'
           AND date_premiere_connexion = date_creation`,
        { transaction }
      )
    })
  },

  down: async queryInterface => {
    await queryInterface.removeColumn('jeune', 'cree_sans_conseiller')
  }
}
