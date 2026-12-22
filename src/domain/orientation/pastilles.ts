export namespace Pastilles {
  export interface Pastille {
    codeCentreInteret: string
    libelle: string
  }

  export interface Question {
    code: string
    titre: string
    pastilles: Pastille[]
  }
}

// L'ordre des questions et des pastilles est celui des écrans de l'app
export const QUESTIONS_ORIENTATION: readonly Pastilles.Question[] = [
  {
    code: 'AIMES_FAIRE',
    titre: "Qu'est-ce que tu aimes faire ?",
    pastilles: [
      { codeCentreInteret: '27', libelle: 'Cuisiner' },
      { codeCentreInteret: '14', libelle: 'Travailler de mes mains' },
      { codeCentreInteret: '13', libelle: 'Faire du sport' },
      { codeCentreInteret: '7', libelle: 'Dessiner' },
      { codeCentreInteret: '19', libelle: 'Conduire, piloter' },
      { codeCentreInteret: '1', libelle: 'Créer, construire, rénover' },
      { codeCentreInteret: '15', libelle: 'Compter, calculer' },
      { codeCentreInteret: '30', libelle: "Faire de l'art" },
      { codeCentreInteret: '18', libelle: 'Organiser, planifier' },
      { codeCentreInteret: '12', libelle: 'Écrire' }
    ]
  },
  {
    code: 'COMPTE_POUR_TOI',
    titre: "Qu'est-ce qui compte pour toi ?",
    pastilles: [
      { codeCentreInteret: '22', libelle: 'Prendre soin des autres' },
      { codeCentreInteret: '17', libelle: "M'occuper d'animaux" },
      { codeCentreInteret: '4', libelle: 'Rencontrer des gens' },
      { codeCentreInteret: '9', libelle: 'Être dans la nature' },
      { codeCentreInteret: '21', libelle: "M'occuper d'enfants" },
      { codeCentreInteret: '23', libelle: 'Protéger et secourir' },
      { codeCentreInteret: '20', libelle: "Protéger l'environnement" },
      { codeCentreInteret: '24', libelle: 'Apprendre aux autres' },
      { codeCentreInteret: '5', libelle: 'Être utile au public' },
      { codeCentreInteret: '8', libelle: 'Convaincre' }
    ]
  },
  {
    code: 'T_ATTIRE',
    titre: "Qu'est-ce qui t'attire ?",
    pastilles: [
      { codeCentreInteret: '29', libelle: 'Les nouvelles technologies' },
      { codeCentreInteret: '16', libelle: 'Les voyages' },
      { codeCentreInteret: '25', libelle: 'Les sensations fortes' },
      { codeCentreInteret: '10', libelle: 'Les découvertes' },
      { codeCentreInteret: '3', libelle: 'Le commerce' },
      { codeCentreInteret: '28', libelle: 'Les autres cultures' },
      { codeCentreInteret: '2', libelle: 'Diriger une équipe' },
      { codeCentreInteret: '26', libelle: 'Les coulisses' },
      { codeCentreInteret: '11', libelle: 'Les règles et la loi' },
      { codeCentreInteret: '6', libelle: 'Le travail minutieux' }
    ]
  }
]

const LIBELLES_PAR_CODE_CENTRE_INTERET: ReadonlyMap<string, string> = new Map(
  QUESTIONS_ORIENTATION.flatMap(question =>
    question.pastilles.map(pastille => [
      pastille.codeCentreInteret,
      pastille.libelle
    ])
  )
)

export const CODES_CENTRES_INTERET_DES_PASTILLES: readonly string[] = [
  ...LIBELLES_PAR_CODE_CENTRE_INTERET.keys()
]

export function libelleDeLaPastille(
  codeCentreInteret: string
): string | undefined {
  return LIBELLES_PAR_CODE_CENTRE_INTERET.get(codeCentreInteret)
}
