import { DesarchiverJeuneCommandHandler } from '../../../../src/application/commands/support/desarchiver-jeune.command.handler'
import { DesarchivageJeuneService } from '../../../../src/application/commands/support/desarchivage-jeune.service.db'
import { MauvaiseCommandeError } from '../../../../src/building-blocks/types/domain-error'
import {
  emptySuccess,
  failure,
  success
} from '../../../../src/building-blocks/types/result'
import { expect, StubbedClass, stubClass } from '../../../utils'

describe('DesarchiverJeuneCommandHandler', () => {
  let handler: DesarchiverJeuneCommandHandler
  let desarchivageService: StubbedClass<DesarchivageJeuneService>

  const resultatDesarchivage = success({
    idJeune: 'jeune-id',
    fusionAvecCompteRecree: false,
    rattacheAuConseiller: false,
    emailRestaure: true,
    actionsRestaurees: 1,
    rendezVousRestaures: 1,
    actionsIgnoreesDoublon: 0,
    rendezVousIgnoresDoublon: 0,
    animationsCollectivesNonRestaurees: 0,
    favorisRestaures: 2,
    recherchesRestaurees: 1,
    messagesRestaures: 3
  })

  beforeEach(() => {
    desarchivageService = stubClass(DesarchivageJeuneService)
    desarchivageService.verifierHorsMigration.resolves(emptySuccess())
    handler = new DesarchiverJeuneCommandHandler(desarchivageService)
  })

  describe('handle', () => {
    it('désarchive vers le conseiller en acceptant une archive sans email', async () => {
      // Given
      desarchivageService.desarchiver
        .withArgs(42, 'conseiller-id', { accepterArchiveSansEmail: true })
        .resolves(resultatDesarchivage)

      // When
      const result = await handler.handle({
        idArchive: 42,
        idConseiller: 'conseiller-id'
      })

      // Then
      expect(result).to.deep.equal(resultatDesarchivage)
      expect(
        desarchivageService.fusionnerAvecLeCompte
      ).not.to.have.been.called()
    })

    it('force la fusion avec le compte fourni', async () => {
      // Given
      desarchivageService.fusionnerAvecLeCompte
        .withArgs(42, 'jeune-recree')
        .resolves(resultatDesarchivage)

      // When
      const result = await handler.handle({
        idArchive: 42,
        idJeuneRecree: 'jeune-recree'
      })

      // Then
      expect(result).to.deep.equal(resultatDesarchivage)
      expect(desarchivageService.desarchiver).not.to.have.been.called()
      expect(
        desarchivageService.verifierHorsMigration
      ).not.to.have.been.called()
    })

    it('refuse idConseiller et idJeuneRecree renseignés ensemble', async () => {
      // When
      const result = await handler.handle({
        idArchive: 42,
        idConseiller: 'conseiller-id',
        idJeuneRecree: 'jeune-recree'
      })

      // Then
      expect(result).to.deep.equal(
        failure(
          new MauvaiseCommandeError(
            'Renseigner idConseiller ou idJeuneRecree, pas les deux : le compte recréé garde son conseiller'
          )
        )
      )
      expect(
        desarchivageService.fusionnerAvecLeCompte
      ).not.to.have.been.called()
      expect(desarchivageService.desarchiver).not.to.have.been.called()
    })

    it('refuse un conseiller encore dans une population de migration', async () => {
      // Given
      const erreur = failure(new MauvaiseCommandeError('en migration'))
      desarchivageService.verifierHorsMigration
        .withArgs('conseiller-id')
        .resolves(erreur)

      // When
      const result = await handler.handle({
        idArchive: 42,
        idConseiller: 'conseiller-id'
      })

      // Then
      expect(result).to.deep.equal(erreur)
      expect(desarchivageService.desarchiver).not.to.have.been.called()
    })

    it('retourne MauvaiseCommandeError sans idConseiller ni idJeuneRecree', async () => {
      // When
      const result = await handler.handle({ idArchive: 42 })

      // Then
      expect(result).to.deep.equal(
        failure(
          new MauvaiseCommandeError(
            'Renseigner idConseiller pour recréer le jeune, ou idJeuneRecree pour fusionner avec un compte existant'
          )
        )
      )
    })
  })
})
