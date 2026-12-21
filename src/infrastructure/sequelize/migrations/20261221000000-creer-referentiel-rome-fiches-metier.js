'use strict'

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable('referentiel_rome_fiche_metier', {
      code_rome: {
        type: Sequelize.STRING,
        primaryKey: true,
        allowNull: false
      },
      libelle: { type: Sequelize.STRING, allowNull: false },
      definition: { type: Sequelize.TEXT, allowNull: true },
      acces_emploi: { type: Sequelize.TEXT, allowNull: true },
      riasec_majeur: { type: Sequelize.STRING, allowNull: true },
      contextes_travail: {
        type: Sequelize.JSONB,
        allowNull: false,
        defaultValue: []
      },
      obsolete: { type: Sequelize.BOOLEAN, allowNull: false },
      active: { type: Sequelize.BOOLEAN, allowNull: false },
      date_maj: { type: Sequelize.DATE, allowNull: false }
    })

    await queryInterface.createTable('referentiel_rome_centre_interet', {
      code: { type: Sequelize.STRING, primaryKey: true, allowNull: false },
      libelle: { type: Sequelize.STRING, allowNull: false },
      date_maj: { type: Sequelize.DATE, allowNull: false }
    })

    await queryInterface.createTable(
      'referentiel_rome_fiche_metier_centre_interet',
      {
        code_rome: {
          type: Sequelize.STRING,
          primaryKey: true,
          allowNull: false,
          references: {
            model: 'referentiel_rome_fiche_metier',
            key: 'code_rome'
          },
          onDelete: 'CASCADE'
        },
        code_centre_interet: {
          type: Sequelize.STRING,
          primaryKey: true,
          allowNull: false,
          references: { model: 'referentiel_rome_centre_interet', key: 'code' },
          onDelete: 'RESTRICT'
        },
        principal: { type: Sequelize.BOOLEAN, allowNull: false }
      }
    )

    await queryInterface.addIndex(
      'referentiel_rome_fiche_metier_centre_interet',
      ['code_centre_interet'],
      {
        name: 'idx_rome_fiche_metier_centre_interet_code_centre_interet'
      }
    )
  },

  down: async queryInterface => {
    await queryInterface.dropTable(
      'referentiel_rome_fiche_metier_centre_interet'
    )
    await queryInterface.dropTable('referentiel_rome_centre_interet')
    await queryInterface.dropTable('referentiel_rome_fiche_metier')
  }
}
