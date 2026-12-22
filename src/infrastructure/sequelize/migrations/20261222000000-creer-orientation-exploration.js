'use strict'

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.createTable(
        'orientation_exploration',
        {
          id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
          id_jeune: {
            type: Sequelize.STRING,
            allowNull: true,
            references: { model: 'jeune', key: 'id' },
            onDelete: 'SET NULL'
          },
          id_invite: {
            type: Sequelize.STRING,
            allowNull: true,
            references: { model: 'jeune_invite', key: 'id' },
            onDelete: 'SET NULL'
          },
          structure: { type: Sequelize.STRING, allowNull: false },
          dispositif: { type: Sequelize.STRING, allowNull: true },
          version_algo: { type: Sequelize.STRING, allowNull: false },
          nb_candidates: { type: Sequelize.INTEGER, allowNull: false },
          entrees: { type: Sequelize.JSONB, allowNull: false },
          resultat: { type: Sequelize.JSONB, allowNull: true },
          date_creation: { type: Sequelize.DATE, allowNull: false },
          date_resultat: { type: Sequelize.DATE, allowNull: true }
        },
        { transaction }
      )
      await queryInterface.sequelize.query(
        `ALTER TABLE orientation_exploration
         ADD CONSTRAINT orientation_exploration_resultat_check
         CHECK ((resultat IS NULL) = (date_resultat IS NULL))`,
        { transaction }
      )
      await queryInterface.addIndex('orientation_exploration', ['id_jeune'], {
        name: 'idx_orientation_exploration_id_jeune',
        transaction
      })
      await queryInterface.addIndex('orientation_exploration', ['id_invite'], {
        name: 'idx_orientation_exploration_id_invite',
        transaction
      })
      await queryInterface.addIndex(
        'orientation_exploration',
        ['date_creation'],
        {
          name: 'idx_orientation_exploration_date_creation',
          transaction
        }
      )

      await queryInterface.createTable(
        'orientation_proposition',
        {
          id: { type: Sequelize.UUID, primaryKey: true, allowNull: false },
          id_exploration: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'orientation_exploration', key: 'id' },
            onDelete: 'CASCADE'
          },
          ordre: { type: Sequelize.INTEGER, allowNull: false },
          code_rome: {
            type: Sequelize.STRING,
            allowNull: false,
            references: {
              model: 'referentiel_rome_fiche_metier',
              key: 'code_rome'
            },
            onDelete: 'RESTRICT'
          },
          date_maj_fiche: { type: Sequelize.DATE, allowNull: false },
          raisons: { type: Sequelize.JSONB, allowNull: false },
          decision: { type: Sequelize.STRING, allowNull: true },
          date_decision: { type: Sequelize.DATE, allowNull: true }
        },
        { transaction }
      )
      await queryInterface.sequelize.query(
        `ALTER TABLE orientation_proposition
         ADD CONSTRAINT orientation_proposition_ordre_unique
         UNIQUE (id_exploration, ordre),
         ADD CONSTRAINT orientation_proposition_decision_check
         CHECK (decision IN ('AIME', 'PASSE')),
         ADD CONSTRAINT orientation_proposition_date_decision_check
         CHECK ((decision IS NULL) = (date_decision IS NULL))`,
        { transaction }
      )
    })
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.dropTable('orientation_proposition', { transaction })
      await queryInterface.dropTable('orientation_exploration', { transaction })
    })
  }
}
