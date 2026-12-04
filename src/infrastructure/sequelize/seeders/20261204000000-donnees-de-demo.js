'use strict'

// Données locales pour essayer l'API. Les ids doivent correspondre au claim userId
// des tokens émis par l'OIDC configuré : adapter ID_CONSEILLER_DEMO / ID_JEUNE_DEMO si besoin.
const ID_CONSEILLER = process.env.ID_CONSEILLER_DEMO || 'conseiller-1'
const ID_JEUNE = process.env.ID_JEUNE_DEMO || 'jeune-1'

module.exports = {
  async up(queryInterface) {
    await queryInterface.bulkInsert('conseiller', [
      { id: ID_CONSEILLER, prenom: 'Nils', nom: 'Tavernier' },
      { id: 'conseiller-2', prenom: 'Albert', nom: 'Durant' }
    ])
    await queryInterface.bulkInsert('jeune', [
      { id: ID_JEUNE, prenom: 'Kenji', nom: 'Girac', id_conseiller: ID_CONSEILLER },
      { id: 'jeune-2', prenom: 'Lucie', nom: 'Martin', id_conseiller: ID_CONSEILLER },
      { id: 'jeune-3', prenom: 'Paul', nom: 'Dupont', id_conseiller: 'conseiller-2' }
    ])

    const maintenant = new Date()
    const demainA10h = new Date(maintenant)
    demainA10h.setDate(demainA10h.getDate() + 1)
    demainA10h.setHours(10, 0, 0, 0)
    const dansCinqJours = new Date(maintenant)
    dansCinqJours.setDate(dansCinqJours.getDate() + 5)

    const action = (id, idJeune, contenu, statut, dateEcheance, createur) => ({
      id,
      id_jeune: idJeune,
      contenu,
      statut,
      date_creation: maintenant,
      date_echeance: dateEcheance,
      date_fin_reelle: statut === 'TERMINEE' ? maintenant : null,
      id_createur: createur.id,
      type_createur: createur.type
    })
    const conseiller = { id: ID_CONSEILLER, type: 'CONSEILLER' }
    const jeune = { id: ID_JEUNE, type: 'JEUNE' }

    await queryInterface.bulkInsert('action', [
      action('8a1c8a5e-0001-4c2e-9d6b-000000000001', ID_JEUNE, 'Mettre à jour mon CV', 'PAS_COMMENCEE', demainA10h, conseiller),
      action('8a1c8a5e-0001-4c2e-9d6b-000000000002', ID_JEUNE, 'Postuler à 3 offres', 'EN_COURS', demainA10h, jeune),
      action('8a1c8a5e-0001-4c2e-9d6b-000000000003', ID_JEUNE, "S'inscrire à l'atelier CV", 'TERMINEE', demainA10h, conseiller),
      action('8a1c8a5e-0001-4c2e-9d6b-000000000004', 'jeune-2', "Préparer l'entretien", 'PAS_COMMENCEE', dansCinqJours, conseiller)
    ])
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('action', null, {})
    await queryInterface.bulkDelete('jeune', null, {})
    await queryInterface.bulkDelete('conseiller', null, {})
  }
}
