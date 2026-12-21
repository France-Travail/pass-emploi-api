import { expect } from 'chai'
import { compilerFeature } from './compiler-feature'
import { ReferentielRome } from './referentiel-rome'
import { ScenarioOrientation } from './scenario-orientation'

const referentiel = ReferentielRome.charger()

function feature(...etapes: string[]): string {
  return [
    '# language: fr',
    'Fonctionnalité: Orientation',
    '  Scénario: Un jeune',
    ...etapes.map(etape => `    ${etape}`)
  ].join('\n')
}

function compiler(source: string): ScenarioOrientation[] {
  return compilerFeature(source, 'jeune.feature', referentiel).scenarios
}

describe('compilerFeature', () => {
  it('compile un profil stable et ses attendus', () => {
    // Given
    const source = feature(
      "Étant donné un jeune qui choisit la pastille « J'aime l'activité physique »",
      'Et qui est intéressé par le domaine « Hôtellerie-restauration, tourisme, loisirs et animation »',
      "Et qui n'est pas intéressé par le domaine « Support à l'entreprise »",
      "Et qui n'est pas intéressé par la fiche « Sportif professionnel / Sportive professionnelle »",
      "Quand il fait son exploration jusqu'au résultat",
      'Alors son top 3 contient au moins une fiche parmi :',
      '  | Educateur sportif / Educatrice sportive |',
      '  | Animateur / Animatrice de loisirs sportifs |',
      "Et son top 3 ne contient aucune fiche du domaine « Support à l'entreprise »"
    )

    // When
    const scenarios = compiler(source)

    // Then
    expect(scenarios).to.deep.equal([
      {
        nom: 'Un jeune',
        profil: {
          pastilles: ['13'],
          verdicts: [
            {
              cible: { portee: 'DOMAINE', codes: ['G'] },
              decision: 'INTERESSE'
            },
            {
              cible: { portee: 'DOMAINE', codes: ['M'] },
              decision: 'PAS_INTERESSE'
            },
            {
              cible: { portee: 'FICHE', codes: ['L1401'] },
              decision: 'PAS_INTERESSE'
            }
          ],
          regles: []
        },
        attendus: [
          {
            type: 'DANS_TOP3',
            cible: { portee: 'FICHE', codes: ['G1204', 'G1209'] }
          },
          {
            type: 'JAMAIS_DANS_TOP3',
            cible: { portee: 'DOMAINE', codes: ['M'] }
          }
        ]
      }
    ])
  })

  it("compile un revirement et les attendus qui s'y réfèrent", () => {
    // Given
    const source = feature(
      "Étant donné un jeune qui choisit la pastille « J'aime le travail manuel »",
      "Et qui n'est pas intéressé par le domaine « Santé »",
      "Et qui, dès qu'il a vu « Ambulancier / Ambulancière », devient intéressé par les fiches :",
      '  | Ambulancier / Ambulancière |',
      '  | Aide-soignant / Aide-soignante |',
      'Et qui reste pas intéressé par les fiches :',
      '  | Infirmier / Infirmière anesthésiste (IADE) |',
      "Quand il fait son exploration jusqu'au résultat",
      'Alors une fiche parmi les suivantes lui est proposée dans les 15 premières cartes :',
      '  | Ambulancier / Ambulancière |',
      "Et s'il a vu « Ambulancier / Ambulancière », son top 3 contient au moins une fiche où il est devenu intéressé",
      'Et son top 3 ne contient aucune des fiches où il est resté pas intéressé'
    )

    // When
    const [scenario] = compiler(source)

    // Then
    expect(scenario.profil.regles).to.deep.equal([
      {
        conditionA_VU: 'J1305',
        verdicts: [
          {
            cible: { portee: 'FICHE', codes: ['J1305', 'J1501'] },
            decision: 'INTERESSE'
          },
          {
            cible: { portee: 'FICHE', codes: ['J1503'] },
            decision: 'PAS_INTERESSE'
          }
        ]
      }
    ])
    expect(scenario.attendus).to.deep.equal([
      {
        type: 'APPARAIT_AVANT',
        cible: { portee: 'FICHE', codes: ['J1305'] },
        nombreDeCartes: 15
      },
      {
        type: 'DANS_TOP3',
        siVu: 'J1305',
        cible: { portee: 'FICHE', codes: ['J1305', 'J1501'] }
      },
      {
        type: 'JAMAIS_DANS_TOP3',
        cible: { portee: 'FICHE', codes: ['J1503'] }
      }
    ])
  })

  describe('erreurs', () => {
    it('cite le fichier, la ligne et la phrase la plus proche pour une phrase inconnue', () => {
      // Given
      const source = feature(
        "Étant donné un jeune qui choisit la pastille « J'aime le travail manuel »",
        'Et qui est intéressé par le dommaine « Santé »'
      )

      // When / Then
      expect(() => compiler(source)).to.throw('jeune.feature:5')
      expect(() => compiler(source)).to.throw('Phrase inconnue')
      expect(() => compiler(source)).to.throw(
        'Vouliez-vous dire : « qui est intéressé par le domaine « … » »'
      )
    })

    it('cite le fichier, la ligne et le libellé proche pour un intitulé inconnu', () => {
      // Given
      const source = feature(
        "Étant donné un jeune qui choisit la pastille « J'aime le travail manuel »",
        "Et qui n'est pas intéressé par la fiche « Sportif / Sportive professionnel(le) »"
      )

      // When / Then
      expect(() => compiler(source)).to.throw('jeune.feature:5')
      expect(() => compiler(source)).to.throw(
        '« Sportif professionnel / Sportive professionnelle »'
      )
    })

    it('exige un tableau sous une phrase qui en attend un', () => {
      // Given
      const source = feature(
        "Étant donné un jeune qui choisit la pastille « J'aime le travail manuel »",
        "Quand il fait son exploration jusqu'au résultat",
        'Alors son top 3 contient au moins une fiche parmi :'
      )

      // When / Then
      expect(() => compiler(source)).to.throw('jeune.feature:6')
      expect(() => compiler(source)).to.throw('tableau')
    })

    it('refuse « reste pas intéressé » sans revirement juste avant', () => {
      // Given
      const source = feature(
        "Étant donné un jeune qui choisit la pastille « J'aime le travail manuel »",
        'Et qui reste pas intéressé par les fiches :',
        '  | Ambulancier / Ambulancière |'
      )

      // When / Then
      expect(() => compiler(source)).to.throw('jeune.feature:5')
      expect(() => compiler(source)).to.throw("dès qu'il a vu")
    })

    it("refuse un scénario sans étape d'exploration", () => {
      // Given
      const source = feature(
        "Étant donné un jeune qui choisit la pastille « J'aime le travail manuel »"
      )

      // When / Then
      expect(() => compiler(source)).to.throw('jeune.feature:3')
      expect(() => compiler(source)).to.throw(
        "il fait son exploration jusqu'au résultat"
      )
    })

    it('cite le fichier pour une erreur de syntaxe Gherkin', () => {
      // Given
      const source = feature(
        "Étant donné un jeune qui choisit la pastille « J'aime le travail manuel »",
        '  qui continue sur une deuxième ligne'
      )

      // When / Then
      expect(() => compiler(source)).to.throw('jeune.feature')
    })
  })
})
