import {
  ForbiddenException,
  Logger,
  UnauthorizedException
} from '@nestjs/common'
import { StubbedType, stubInterface } from '@salesforce/ts-sinon'
import { expect } from 'chai'
import { createSandbox, restore, SinonStub, stub } from 'sinon'
import { ErreurHttp } from '../../../src/building-blocks/types/domain-error'
import { failure, success } from '../../../src/building-blocks/types/result'
import { Conseiller } from '../../../src/domain/milo/conseiller'
import { Core } from '../../../src/domain/core'
import { OidcClient } from 'src/infrastructure/clients/oidc-client.db'
import { MiloClient } from '../../../src/infrastructure/clients/milo/milo-client'
import { ConseillerSqlModel } from '../../../src/infrastructure/sequelize/models/conseiller.sql-model'
import { StructureMiloSqlModel } from '../../../src/infrastructure/sequelize/models/structure-milo.sql-model'
import { DateService } from '../../../src/utils/date-service'
import { uneDatetime } from '../../fixtures/date.fixture'
import { uneStructureConseillerMiloDto } from '../../fixtures/milo-dto.fixture'
import { unConseillerDto } from '../../fixtures/sql-models/conseiller.sql-model'
import { StubbedClass, stubClass } from '../../utils'
import { getDatabase } from '../../utils/database-for-testing'
import { getAPMInstance } from '../../../src/infrastructure/monitoring/apm.init'
import { AgenceSqlModel } from '../../../src/infrastructure/sequelize/models/agence.sql-model'
import { RegionSqlModel } from '../../../src/infrastructure/sequelize/models/region.sql-model'
import { uneRegionDto } from '../../fixtures/sql-models/region.sql-model'

const maintenant = uneDatetime()

describe('Conseiller.Milo', () => {
  describe('Service', () => {
    let conseillerMiloService: Conseiller.Milo.Service
    let conseillerMiloRepository: StubbedType<Conseiller.Milo.Repository>
    let miloClient: StubbedClass<MiloClient>
    let oidcClient: StubbedClass<OidcClient>
    let dateService: StubbedClass<DateService>

    beforeEach(() => {
      const sandbox = createSandbox()
      conseillerMiloRepository = stubInterface(sandbox)
      miloClient = stubClass(MiloClient)
      oidcClient = stubClass(OidcClient)
      dateService = stubClass(DateService)
      dateService.now.returns(maintenant)
      conseillerMiloService = new Conseiller.Milo.Service(
        conseillerMiloRepository,
        miloClient,
        oidcClient,
        dateService
      )
    })

    describe('recupererEtMettreAJourStructure', () => {
      const idConseiller = 'connu'
      const token = 'tok'
      const idpToken = 'idpTok'
      beforeEach(async () => {
        await getDatabase().cleanPG()
      })

      describe("cas d'erreur", () => {
        afterEach(() => {
          restore()
        })

        it("log et remonte à l'APM lorsque c'est une UnauthorizedException", async () => {
          // Given
          const logError = stub(Logger.prototype, 'error')
          const captureError = getAPMInstance().captureError as SinonStub
          captureError.resetHistory()
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO
            })
          )
          const erreur = new UnauthorizedException({
            statusCode: 401,
            code: 'Unauthorized',
            message: 'token_milo_expired'
          })
          oidcClient.exchangeToken.withArgs(token).rejects(erreur)

          // When
          const promesse =
            conseillerMiloService.recupererEtMettreAJourStructure(
              idConseiller,
              token
            )

          // Then
          await expect(promesse).to.be.rejectedWith(UnauthorizedException)
          expect(logError).to.have.been.calledOnce()
          expect(captureError).to.have.been.calledOnceWithExactly(erreur)
        })

        it("sauvegarde sans logguer, sans remonter à l'APM et sans throw lorsque c'est une ForbiddenException", async () => {
          // Given
          const logError = stub(Logger.prototype, 'error')
          const captureError = getAPMInstance().captureError as SinonStub
          captureError.resetHistory()
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO
            })
          )
          oidcClient.exchangeToken.withArgs(token).rejects(
            new ForbiddenException({
              statusCode: 403,
              code: 'Forbidden',
              message: 'compte_sans_idp_partenaire'
            })
          )

          // When
          const promesse =
            conseillerMiloService.recupererEtMettreAJourStructure(
              idConseiller,
              token
            )

          // Then
          await expect(promesse).to.be.fulfilled()
          expect(logError).not.to.have.been.called()
          expect(captureError).not.to.have.been.called()
          expect(miloClient.getStructureConseiller).not.to.have.been.called()
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly({
            id: idConseiller,
            dateVerificationStructureMilo: maintenant
          })
        })

        it("throw l'erreur lorsque c'est une UnauthorizedException", async () => {
          // Given
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO
            })
          )
          oidcClient.exchangeToken.withArgs(token).rejects(
            new UnauthorizedException({
              statusCode: 401,
              code: 'Unauthorized',
              message: 'token_milo_expired'
            })
          )

          // When
          try {
            await conseillerMiloService.recupererEtMettreAJourStructure(
              idConseiller,
              token
            )
            expect.fail(null, null, 'handle test did not reject with an error')
          } catch (e) {
            // Then
            expect(e).to.deep.equal(
              new UnauthorizedException({
                statusCode: 401,
                code: 'Unauthorized',
                message: 'token_milo_expired'
              })
            )
          }
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly({
            id: idConseiller,
            dateVerificationStructureMilo: maintenant
          })
        })
      })
      describe('cas de non mise à jour', () => {
        it("ne met pas à jour quand le conseiller Milo n'existe pas", async () => {
          // Given
          const idConseillerInconnu = 'inconnu'

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseillerInconnu,
            token
          )

          // Then
          expect(conseillerMiloRepository.save).not.have.been.called()
        })
        it('ne met pas à jour quand la récupération de la structure Milo échoue', async () => {
          // Given
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO
            })
          )
          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(failure(new ErreurHttp('test', 400)))

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly({
            id: idConseiller,
            dateVerificationStructureMilo: maintenant
          })
        })
        it('ne met à jour quand dates connexion et verification invalides', async () => {
          // Given
          const idStructureMilo = '10'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            nomOfficiel: 'test',
            timezone: 'Europe/Paris'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo,
              dateDerniereConnexion: maintenant
                .minus({ minutes: 1 })
                .toJSDate(),
              dateVerificationStructureMilo: maintenant.toJSDate()
            })
          )

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(conseillerMiloRepository.save).not.to.have.been.called()
        })
        it("n'appelle pas Milo quand la structure a déjà été vérifiée depuis la dernière connexion", async () => {
          // Given
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              dateDerniereConnexion: maintenant
                .minus({ seconds: 10 })
                .toJSDate(),
              dateVerificationStructureMilo: maintenant
                .minus({ seconds: 5 })
                .toJSDate()
            })
          )

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(miloClient.getStructureConseiller).not.to.have.been.called()
          expect(conseillerMiloRepository.save).not.to.have.been.called()
        })
        it("n'appelle Milo qu'une fois pour des requêtes concurrentes après une connexion", async () => {
          // Given
          const idStructureMilo = '10'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            nomOfficiel: 'test',
            timezone: 'Europe/Paris'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo,
              dateDerniereConnexion: maintenant.toJSDate(),
              dateVerificationStructureMilo: maintenant
                .minus({ hours: 2 })
                .toJSDate()
            })
          )
          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(
              success(uneStructureConseillerMiloDto({ code: idStructureMilo }))
            )

          // When
          await Promise.all([
            conseillerMiloService.recupererEtMettreAJourStructure(
              idConseiller,
              token
            ),
            conseillerMiloService.recupererEtMettreAJourStructure(
              idConseiller,
              token
            ),
            conseillerMiloService.recupererEtMettreAJourStructure(
              idConseiller,
              token
            )
          ])

          // Then
          expect(miloClient.getStructureConseiller).to.have.been.calledOnce()
          expect(conseillerMiloRepository.save).to.have.been.calledOnce()
        })
      })
      describe('cas de mise à jour', () => {
        it('met à jour date vérification quand la structure Milo est inchangée', async () => {
          // Given
          const idStructureMilo = '10'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            nomOfficiel: 'test',
            timezone: 'Europe/Paris'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo
            })
          )

          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(
              success(uneStructureConseillerMiloDto({ code: idStructureMilo }))
            )

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly({
            id: idConseiller,
            idAgence: idStructureMilo,
            idStructure: idStructureMilo,
            dateVerificationStructureMilo: maintenant
          })
        })
        it('met à jour la structure Milo quand elle existe dans le referentiel', async () => {
          // Given
          const idStructureMilo = '10'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            nomOfficiel: 'test',
            timezone: 'Europe/Paris'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo
            })
          )
          const token = 'tok'
          const idpToken = 'idpTok'
          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)

          const idNouvelleStructure = '11'
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(
              success(
                uneStructureConseillerMiloDto({ code: idNouvelleStructure })
              )
            )
          conseillerMiloRepository.structureExiste
            .withArgs(idNouvelleStructure)
            .resolves(true)

          const conseillerMiloAvecStructure = {
            id: idConseiller,
            idAgence: idNouvelleStructure,
            idStructure: idNouvelleStructure,
            dateVerificationStructureMilo: maintenant
          }

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly(conseillerMiloAvecStructure)
        })
        it('met à jour la structure Milo quand elle existe dans le referentiel sans mettre à jour agence', async () => {
          // Given
          const idStructureMilo = '10'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            nomOfficiel: 'test',
            timezone: 'Europe/Paris'
          })
          await AgenceSqlModel.create({
            id: idStructureMilo,
            codeDepartement: '92',
            nomAgence: 'test',
            nomRegion: 'idf',
            timezone: 'Europe/Paris',
            structure: 'MILO'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo,
              idAgence: idStructureMilo
            })
          )
          const token = 'tok'
          const idpToken = 'idpTok'
          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)

          const idNouvelleStructure = '11'
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(
              success(
                uneStructureConseillerMiloDto({ code: idNouvelleStructure })
              )
            )
          conseillerMiloRepository.structureExiste
            .withArgs(idNouvelleStructure)
            .resolves(true)

          const conseillerMiloAvecStructure = {
            id: idConseiller,
            idStructure: idNouvelleStructure,
            dateVerificationStructureMilo: maintenant
          }

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly(conseillerMiloAvecStructure)
        })
        it("met à jour quand la structure n'a pas été vérifiée depuis la dernière connexion", async () => {
          // Given
          const idStructureMilo = '10'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            nomOfficiel: 'test',
            timezone: 'Europe/Paris'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo,
              dateDerniereConnexion: maintenant
                .minus({ minutes: 5 })
                .toJSDate(),
              dateVerificationStructureMilo: maintenant
                .minus({ hours: 2 })
                .toJSDate()
            })
          )

          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(
              success(uneStructureConseillerMiloDto({ code: idStructureMilo }))
            )

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly({
            id: idConseiller,
            idAgence: idStructureMilo,
            idStructure: idStructureMilo,
            dateVerificationStructureMilo: maintenant
          })
        })
        it('met à jour date quand date connexion invalide et verification valide', async () => {
          // Given
          const idStructureMilo = '10'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            nomOfficiel: 'test',
            timezone: 'Europe/Paris'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo,
              dateDerniereConnexion: maintenant
                .minus({ minutes: 1 })
                .toJSDate(),
              dateVerificationStructureMilo: maintenant
                .minus({ hours: 25 })
                .toJSDate()
            })
          )

          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(
              success(uneStructureConseillerMiloDto({ code: idStructureMilo }))
            )

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly({
            id: idConseiller,
            idAgence: idStructureMilo,
            idStructure: idStructureMilo,
            dateVerificationStructureMilo: maintenant
          })
        })
        it('met à jour date quand date connexion valide et verification invalide', async () => {
          // Given
          const idStructureMilo = '10'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            nomOfficiel: 'test',
            timezone: 'Europe/Paris'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo,
              dateDerniereConnexion: maintenant.toJSDate(),
              dateVerificationStructureMilo: maintenant
                .minus({ hours: 25 })
                .toJSDate()
            })
          )

          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(
              success(uneStructureConseillerMiloDto({ code: idStructureMilo }))
            )

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly({
            id: idConseiller,
            idAgence: idStructureMilo,
            idStructure: idStructureMilo,
            dateVerificationStructureMilo: maintenant
          })
        })
      })
      describe('cas de nouvelle structure', () => {
        it('crée et met à jour la structure Milo du Conseiller', async () => {
          // Given
          const idStructureMilo = '10'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            codeDepartement: '92',
            nomOfficiel: 'test',
            timezone: 'Europe/Paris'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo
            })
          )
          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)

          const idNouvelleStructure = '92063S00'
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(
              success(
                uneStructureConseillerMiloDto({ code: idNouvelleStructure })
              )
            )
          conseillerMiloRepository.structureExiste
            .withArgs(idNouvelleStructure)
            .resolves(false)

          const conseillerMiloAvecStructure = {
            id: idConseiller,
            idAgence: idNouvelleStructure,
            idStructure: idNouvelleStructure,
            dateVerificationStructureMilo: maintenant
          }

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly(conseillerMiloAvecStructure)
        })
        it('prend le libelle de region dans le referentiel plutot que dans la structure', async () => {
          // Given
          await RegionSqlModel.create(
            uneRegionDto({
              code: '93',
              libelle: "Provence-Alpes-Côte d'Azur"
            })
          )
          const idStructureMilo = '92073S00'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            codeDepartement: '92',
            nomOfficiel: 'test',
            nomRegion: "Structure régionale Provence-Alpes-Côte-d'Azur",
            codeRegion: '93',
            timezone: 'Europe/Paris'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo
            })
          )
          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)

          const idNouvelleStructure = '92063S00'
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(
              success(
                uneStructureConseillerMiloDto({ code: idNouvelleStructure })
              )
            )
          conseillerMiloRepository.structureExiste
            .withArgs(idNouvelleStructure)
            .resolves(false)

          const conseillerMiloAvecStructure = {
            id: idConseiller,
            idAgence: idNouvelleStructure,
            idStructure: idNouvelleStructure,
            dateVerificationStructureMilo: maintenant
          }

          const agenceAvant = await AgenceSqlModel.findByPk(idNouvelleStructure)

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly(conseillerMiloAvecStructure)

          const agenceApres = await AgenceSqlModel.findByPk(idNouvelleStructure)
          expect(agenceAvant).to.be.null()
          expect(agenceApres?.nomRegion).to.deep.equal(
            "Provence-Alpes-Côte d'Azur"
          )
        })
        it("n'applique pas de correction figee absente du referentiel", async () => {
          // Given
          await RegionSqlModel.create(
            uneRegionDto({ code: '52', libelle: 'Pays de la Loire' })
          )
          const idStructureMilo = '44073S00'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            codeDepartement: '44',
            nomOfficiel: 'test',
            nomRegion: 'Structure régionale Pays-de-la-Loire',
            codeRegion: '52',
            timezone: 'Europe/Paris'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo
            })
          )
          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)

          const idNouvelleStructure = '44063S00'
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(
              success(
                uneStructureConseillerMiloDto({ code: idNouvelleStructure })
              )
            )
          conseillerMiloRepository.structureExiste
            .withArgs(idNouvelleStructure)
            .resolves(false)

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          const agenceApres = await AgenceSqlModel.findByPk(idNouvelleStructure)
          expect(agenceApres?.nomRegion).to.deep.equal('Pays de la Loire')
        })
        it('crée et met à jour la structure Milo du Conseiller sans mettre à jour agence', async () => {
          // Given
          const idStructureMilo = '10'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            codeDepartement: '92',
            nomOfficiel: 'test',
            timezone: 'Europe/Paris'
          })
          await AgenceSqlModel.create({
            id: idStructureMilo,
            codeDepartement: '92',
            nomAgence: 'test',
            nomRegion: 'idf',
            timezone: 'Europe/Paris',
            structure: 'MILO'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo,
              idAgence: idStructureMilo
            })
          )
          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)

          const idNouvelleStructure = '92063S00'
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(
              success(
                uneStructureConseillerMiloDto({ code: idNouvelleStructure })
              )
            )
          conseillerMiloRepository.structureExiste
            .withArgs(idNouvelleStructure)
            .resolves(false)

          const conseillerMiloAvecStructure = {
            id: idConseiller,
            idStructure: idNouvelleStructure,
            dateVerificationStructureMilo: maintenant
          }

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly(conseillerMiloAvecStructure)
        })
        it('crée et met à jour la structure Milo du Conseiller pour un DOM', async () => {
          // Given
          const idStructureMilo = '10'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            codeDepartement: '972',
            nomOfficiel: 'test',
            timezone: 'America/Martinique'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo
            })
          )
          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)

          const idNouvelleStructure = '97213S00'
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(
              success(
                uneStructureConseillerMiloDto({ code: idNouvelleStructure })
              )
            )
          conseillerMiloRepository.structureExiste
            .withArgs(idNouvelleStructure)
            .resolves(false)

          const conseillerMiloAvecStructure = {
            id: idConseiller,
            idAgence: idNouvelleStructure,
            idStructure: idNouvelleStructure,
            dateVerificationStructureMilo: maintenant
          }

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly(conseillerMiloAvecStructure)
        })
        it('met à null la structure Milo du Conseiller lorsque la récupération du département échoue', async () => {
          // Given
          const idStructureMilo = '10'
          await StructureMiloSqlModel.create({
            id: idStructureMilo,
            codeDepartement: '92',
            nomOfficiel: 'test',
            timezone: 'Europe/Paris'
          })
          await ConseillerSqlModel.create(
            unConseillerDto({
              id: idConseiller,
              structure: Core.Structure.MILO,
              idStructureMilo
            })
          )
          oidcClient.exchangeToken.withArgs(token).resolves(idpToken)

          const idNouvelleStructure = '94063S00'
          miloClient.getStructureConseiller
            .withArgs(idpToken)
            .resolves(
              success(
                uneStructureConseillerMiloDto({ code: idNouvelleStructure })
              )
            )
          conseillerMiloRepository.structureExiste
            .withArgs(idNouvelleStructure)
            .resolves(false)

          const conseillerMiloAvecStructure = {
            id: idConseiller,
            idAgence: null,
            idStructure: null,
            dateVerificationStructureMilo: maintenant
          }

          // When
          await conseillerMiloService.recupererEtMettreAJourStructure(
            idConseiller,
            token
          )

          // Then
          expect(
            conseillerMiloRepository.save
          ).to.have.been.calledOnceWithExactly(conseillerMiloAvecStructure)
        })
      })
    })
  })
})
