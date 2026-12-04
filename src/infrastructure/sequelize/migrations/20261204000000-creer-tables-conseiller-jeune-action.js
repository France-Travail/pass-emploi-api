'use strict'

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.createTable(
        'conseiller',
        {
          id: { type: Sequelize.STRING, primaryKey: true },
          prenom: { type: Sequelize.STRING, allowNull: false },
          nom: { type: Sequelize.STRING, allowNull: false }
        },
        { transaction }
      )

      await queryInterface.createTable(
        'jeune',
        {
          id: { type: Sequelize.STRING, primaryKey: true },
          prenom: { type: Sequelize.STRING, allowNull: false },
          nom: { type: Sequelize.STRING, allowNull: false },
          id_conseiller: {
            type: Sequelize.STRING,
            allowNull: false,
            references: { model: 'conseiller', key: 'id' }
          },
          // Token FCM de l'appareil du jeune, envoyé par l'app mobile.
          push_notification_token: { type: Sequelize.STRING, allowNull: true },
          date_derniere_actualisation_token: {
            type: Sequelize.DATE,
            allowNull: true
          }
        },
        { transaction }
      )
      await queryInterface.addIndex('jeune', ['id_conseiller'], {
        transaction
      })

      await queryInterface.createTable(
        'action',
        {
          id: { type: Sequelize.UUID, primaryKey: true },
          id_jeune: {
            type: Sequelize.STRING,
            allowNull: false,
            references: { model: 'jeune', key: 'id' },
            onDelete: 'CASCADE'
          },
          contenu: { type: Sequelize.STRING(1024), allowNull: false },
          description: { type: Sequelize.STRING(2048), allowNull: true },
          statut: { type: Sequelize.STRING, allowNull: false },
          date_creation: { type: Sequelize.DATE, allowNull: false },
          date_echeance: { type: Sequelize.DATE, allowNull: false },
          date_fin_reelle: { type: Sequelize.DATE, allowNull: true },
          id_createur: { type: Sequelize.STRING, allowNull: false },
          type_createur: { type: Sequelize.STRING, allowNull: false }
        },
        { transaction }
      )
      await queryInterface.addIndex('action', ['id_jeune'], { transaction })
      // Le job de rappel cherche chaque jour les actions ouvertes d'une journée d'échéance.
      await queryInterface.addIndex('action', ['date_echeance'], {
        name: 'action_a_rappeler_idx',
        where: { statut: ['PAS_COMMENCEE', 'EN_COURS'] },
        transaction
      })
    })
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.dropTable('action', { transaction })
      await queryInterface.dropTable('jeune', { transaction })
      await queryInterface.dropTable('conseiller', { transaction })
    })
  }
}
