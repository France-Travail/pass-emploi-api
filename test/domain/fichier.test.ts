import { MauvaiseCommandeError } from 'src/building-blocks/types/domain-error'
import { failure, success } from 'src/building-blocks/types/result'
import { Fichier } from '../../src/domain/fichier'
import { DateService } from '../../src/utils/date-service'
import { IdService } from '../../src/utils/id-service'
import { uneDate } from '../fixtures/date.fixture'
import { unFichier, unFichierACreer } from '../fixtures/fichier.fixture'
import { expect, stubClass } from '../utils'

describe('Fichier', () => {
  let fichierFactory: Fichier.Factory

  beforeEach(() => {
    const idService = stubClass(IdService)
    const dateService = stubClass(DateService)

    idService.uuid.returns('640c1e15-f2dc-4944-8d82-bc421a3c92db')
    dateService.nowJs.returns(uneDate())

    fichierFactory = new Fichier.Factory(idService, dateService)
  })

  describe('creer', () => {
    it('autorise le format pdf', () => {
      // Given
      const fichierACreer = unFichierACreer()
      fichierACreer.fichier.mimeType = 'application/pdf'

      // When
      const result = fichierFactory.creer(fichierACreer)

      // Then
      const fichier: Fichier = unFichier({ mimeType: 'application/pdf' })
      expect(result).to.deep.equal(success(fichier))
    })

    it('autorise le format jpeg', () => {
      // Given
      const fichierACreer = unFichierACreer()
      fichierACreer.fichier.mimeType = 'image/jpeg'

      // When
      const result = fichierFactory.creer(fichierACreer)

      // Then
      const fichier: Fichier = unFichier({ mimeType: 'image/jpeg' })
      expect(result).to.deep.equal(success(fichier))
    })

    it('autorise le format png', () => {
      // Given
      const fichierACreer = unFichierACreer()
      fichierACreer.fichier.mimeType = 'image/png'

      // When
      const result = fichierFactory.creer(fichierACreer)

      // Then
      const fichier: Fichier = unFichier({ mimeType: 'image/png' })
      expect(result).to.deep.equal(success(fichier))
    })

    it('autorise le format webp', () => {
      // Given
      const fichierACreer = unFichierACreer()
      fichierACreer.fichier.mimeType = 'image/webp'

      // When
      const result = fichierFactory.creer(fichierACreer)

      // Then
      const fichier: Fichier = unFichier({ mimeType: 'image/webp' })
      expect(result).to.deep.equal(success(fichier))
    })

    it('retourne une failure quand la taille du fichier est trop grande', () => {
      // When
      const fichierACreer = unFichierACreer()
      fichierACreer.fichier.size = 787878787878
      const result = fichierFactory.creer(fichierACreer)

      // Then
      expect(result).to.deep.equal(
        failure(
          new MauvaiseCommandeError('Taille du fichier supérieure à 5 Mo')
        )
      )
    })

    describe('nom du fichier', () => {
      const messageNomInvalide = 'Nom du fichier invalide : 1 à 255 caractères'

      it('accepte un nom avec accents, espaces, apostrophes et parenthèses', () => {
        // Given
        const nom = "Rapport d’activité (version 2) - l'été.pdf"
        const fichierACreer = unFichierACreer()
        fichierACreer.fichier.name = nom

        // When
        const result = fichierFactory.creer(fichierACreer)

        // Then
        expect(result).to.deep.equal(
          success(unFichier({ nom, mimeType: 'image/jpeg' }))
        )
      })

      it('accepte un nom de 255 caractères', () => {
        // Given
        const nom = 'a'.repeat(255)
        const fichierACreer = unFichierACreer()
        fichierACreer.fichier.name = nom

        // When
        const result = fichierFactory.creer(fichierACreer)

        // Then
        expect(result).to.deep.equal(
          success(unFichier({ nom, mimeType: 'image/jpeg' }))
        )
      })

      it('accepte un nom avec un emoji composé', () => {
        // Given
        const nom = 'photo 👩\u200D💻.png'
        const fichierACreer = unFichierACreer()
        fichierACreer.fichier.name = nom

        // When
        const result = fichierFactory.creer(fichierACreer)

        // Then
        expect(result).to.deep.equal(
          success(unFichier({ nom, mimeType: 'image/jpeg' }))
        )
      })

      const nomsAssainis = {
        'avec un chevron ouvrant': [
          '<iframe srcdoc="x">rapport.pdf',
          '_iframe srcdoc=_x__rapport.pdf'
        ],
        'avec un chevron fermant': ['rapport>.pdf', 'rapport_.pdf'],
        'avec un guillemet': ['rapport".pdf', 'rapport_.pdf'],
        'avec un antislash': ['rapport\\.pdf', 'rapport_.pdf'],
        'avec un retour à la ligne': ['rapport\n.pdf', 'rapport_.pdf'],
        'avec un caractère nul': ['rapport\u0000.pdf', 'rapport_.pdf'],
        'avec un caractère de contrôle C1': [
          'rapport\u0085.pdf',
          'rapport_.pdf'
        ],
        'avec un caractère d’inversion de direction': [
          'facture\u202Efdp.exe',
          'facture_fdp.exe'
        ]
      }
      Object.entries(nomsAssainis).forEach(([cas, [nom, nomAttendu]]) => {
        it(`remplace par un tiret bas les caractères interdits d’un nom ${cas}`, () => {
          // Given
          const fichierACreer = unFichierACreer()
          fichierACreer.fichier.name = nom

          // When
          const result = fichierFactory.creer(fichierACreer)

          // Then
          expect(result).to.deep.equal(
            success(unFichier({ nom: nomAttendu, mimeType: 'image/jpeg' }))
          )
        })
      })

      const nomsInvalides = {
        vide: '',
        'de 256 caractères': 'a'.repeat(256)
      }
      Object.entries(nomsInvalides).forEach(([cas, nom]) => {
        it(`retourne une failure pour un nom ${cas}`, () => {
          // Given
          const fichierACreer = unFichierACreer()
          fichierACreer.fichier.name = nom

          // When
          const result = fichierFactory.creer(fichierACreer)

          // Then
          expect(result).to.deep.equal(
            failure(new MauvaiseCommandeError(messageNomInvalide))
          )
        })
      })
    })

    it('retourne une failure quand le type du fichier est invalide', () => {
      // When
      const fichierACreer = unFichierACreer()
      fichierACreer.fichier.mimeType = 'video/mpeg'
      const result = fichierFactory.creer(fichierACreer)

      // Then
      expect(result).to.deep.equal(
        failure(
          new MauvaiseCommandeError('Types acceptés : pdf, png, jpg, webp')
        )
      )
    })
  })
})
