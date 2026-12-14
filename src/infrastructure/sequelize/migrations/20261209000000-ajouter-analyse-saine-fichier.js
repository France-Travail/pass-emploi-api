'use strict'

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async transaction => {
      await queryInterface.addColumn(
        'fichier',
        'analyse_saine',
        { type: Sequelize.BOOLEAN, allowNull: false, defaultValue: false },
        { transaction }
      )
      // Le verdict n'était tracé que dans Firebase : une PJ jeune encore présente avec une analyse lancée est
      // réputée saine (une malveillante est supprimée). Inclut les rares analyses jamais conclues, déjà téléchargeables avant.
      await queryInterface.sequelize.query(
        `UPDATE fichier SET analyse_saine = true
         WHERE type_createur = 'JEUNE' AND id_analyse IS NOT NULL AND date_suppression IS NULL`,
        { transaction }
      )
    })
  },

  async down(queryInterface) {
    await queryInterface.removeColumn('fichier', 'analyse_saine')
  }
}
