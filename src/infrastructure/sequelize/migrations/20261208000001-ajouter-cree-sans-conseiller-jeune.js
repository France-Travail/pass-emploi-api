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
      await queryInterface.sequelize.query(
        `UPDATE jeune
         SET cree_sans_conseiller = true
         WHERE structure = 'FRANCE_TRAVAIL'
           AND (
             dispositif IN ('DEMANDEUR_D_EMPLOI', 'ESPACE_CANDIDAT')
             OR (
               date_premiere_connexion >= date_creation
               AND date_premiere_connexion - date_creation < interval '1 second'
             )
           )`,
        { transaction }
      )
    })
  },

  down: async queryInterface => {
    await queryInterface.removeColumn('jeune', 'cree_sans_conseiller')
  }
}
