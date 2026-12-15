import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException
} from '@nestjs/common'
import { RuntimeException } from '@nestjs/core/errors/exceptions/runtime.exception'
import axios from 'axios'
import * as nock from 'nock'
import { OidcClient } from 'src/infrastructure/clients/oidc-client.db'
import { Profil } from '../../../src/domain/profil'
import { ExternalApiLoggerService } from '../../../src/utils/external-api-logger.service'
import { expect, stubClass } from '../../utils'
import { testConfig } from '../../utils/module-for-testing'
import { JeuneSqlModel } from '../../../src/infrastructure/sequelize/models/jeune.sql-model'
import { unJeuneDto } from '../../fixtures/sql-models/jeune.sql-model'
import { ConseillerSqlModel } from '../../../src/infrastructure/sequelize/models/conseiller.sql-model'
import { unConseillerDto } from '../../fixtures/sql-models/conseiller.sql-model'
import { getDatabase } from '../../utils/database-for-testing'

describe('OidcClient', () => {
  let oidcClient: OidcClient
  const configService = testConfig()
  const issuerUrl = configService.get('oidc').issuerUrl
  const clientId = configService.get('oidc').clientId
  const clientSecret = configService.get('oidc').clientSecret

  beforeEach(async () => {
    const externalApiLogger = stubClass(ExternalApiLoggerService)
    externalApiLogger.createAxios.returns(axios.create())
    oidcClient = new OidcClient(configService, externalApiLogger)
  })

  describe('exchangeToken', () => {
    const cheminToken = '/protocol/openid-connect/token'

    it('retourne le token échangé', async () => {
      // Given
      nock(issuerUrl)
        .post(cheminToken)
        .reply(200, { access_token: 'token-echange' })

      // When
      const token = await oidcClient.exchangeToken(
        'bearer',
        Profil.Structure.MILO
      )

      // Then
      expect(token).to.equal('token-echange')
    })

    it('lève une ForbiddenException lorsque le compte n’a pas d’IdP partenaire', async () => {
      // Given
      nock(issuerUrl).post(cheminToken).reply(400, {
        error: 'invalid_request',
        error_description: 'compte_sans_idp_partenaire'
      })

      // When
      const erreur = await oidcClient
        .exchangeToken('bearer', Profil.Structure.MILO)
        .catch(e => e)

      // Then
      expect(erreur).to.be.instanceOf(ForbiddenException)
      expect(erreur.getStatus()).to.equal(403)
      expect(erreur.getResponse()).to.deep.equal({
        statusCode: 403,
        code: 'Forbidden',
        message: 'compte_sans_idp_partenaire'
      })
    })

    describe('quand l’erreur ne vient pas d’un compte sans IdP partenaire', () => {
      const cas = [
        {
          structure: Profil.Structure.MILO,
          message: 'token_milo_expired'
        },
        {
          structure: Profil.Structure.FRANCE_TRAVAIL,
          message: 'token_pole_emploi_expired'
        },
        {
          structure: Profil.Structure.CONSEIL_DEPARTEMENTAL,
          message: 'token_pole_emploi_expired'
        },
        {
          structure: undefined,
          message: 'token_expired'
        }
      ]
      cas.forEach(({ structure, message }) => {
        it(`lève une UnauthorizedException ${message} pour la structure ${structure}`, async () => {
          // Given
          nock(issuerUrl).post(cheminToken).reply(400, {
            error: 'invalid_grant',
            error_description: 'token expiré'
          })

          // When
          const erreur = await oidcClient
            .exchangeToken('bearer', structure)
            .catch(e => e)

          // Then
          expect(erreur).to.be.instanceOf(UnauthorizedException)
          expect(erreur.getResponse()).to.deep.equal({
            statusCode: 401,
            code: 'Unauthorized',
            message
          })
        })
      })

      it('lève une UnauthorizedException token_milo_expired lorsque la réponse 400 n’a pas de corps', async () => {
        // Given
        nock(issuerUrl).post(cheminToken).reply(400)

        // When
        const erreur = await oidcClient
          .exchangeToken('bearer', Profil.Structure.MILO)
          .catch(e => e)

        // Then
        expect(erreur).to.be.instanceOf(UnauthorizedException)
        expect(erreur.getResponse().message).to.equal('token_milo_expired')
      })

      it('lève une UnauthorizedException token_exchange_error lorsque connect répond en 5xx', async () => {
        // Given
        nock(issuerUrl).post(cheminToken).reply(503)

        // When
        const erreur = await oidcClient
          .exchangeToken('bearer', Profil.Structure.MILO)
          .catch(e => e)

        // Then
        expect(erreur).to.be.instanceOf(UnauthorizedException)
        expect(erreur.getResponse().message).to.equal('token_exchange_error')
      })

      it('lève une UnauthorizedException token_exchange_error lorsque la requête expire', async () => {
        // Given
        nock(issuerUrl)
          .post(cheminToken)
          .replyWithError(
            Object.assign(new Error('timeout'), { code: 'ECONNABORTED' })
          )

        // When
        const erreur = await oidcClient
          .exchangeToken('bearer', Profil.Structure.MILO)
          .catch(e => e)

        // Then
        expect(erreur).to.be.instanceOf(UnauthorizedException)
        expect(erreur.getResponse().message).to.equal('token_exchange_error')
      })
    })
  })

  describe('deleteUserByIdUser', () => {
    const apiUrl = configService.get('oidc').issuerApiUrl
    it('echoue lorsque la récupération du token est en erreur', async () => {
      // Given
      nock(issuerUrl)
        .post('/protocol/openid-connect/token', {
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret
        })
        .reply(400)

      try {
        // When
        await oidcClient.deleteUserByIdUser('id')
        expect.fail(null, null, 'handle test did not reject with an error')
      } catch (e) {
        // Then
        expect(e).to.be.an.instanceOf(RuntimeException)
      }
    })
    it("echoue lorsque la récupération de l'utilisateur est en erreur", async () => {
      // Given
      const token = 'tok'
      nock(issuerUrl)
        .post('/protocol/openid-connect/token', {
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret
        })
        .reply(200, { access_token: token })

      const idUser = 'id'
      nock(apiUrl).get(`/users?q=id_user:${idUser}`).reply(400)

      try {
        // When
        await oidcClient.deleteUserByIdUser(idUser)
        expect.fail(null, null, 'handle test did not reject with an error')
      } catch (e) {
        // Then
        expect(e).to.be.an.instanceOf(RuntimeException)
      }
    })
    it("passe lorsque la récupération de l'utilisateur est 404", async () => {
      // Given
      const token = 'tok'
      nock(issuerUrl)
        .post('/protocol/openid-connect/token', {
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret
        })
        .reply(200, { access_token: token })

      const idUser = 'id'
      nock(apiUrl).get(`/users?q=id_user:${idUser}`).reply(404)

      try {
        // When
        await oidcClient.deleteUserByIdUser(idUser)
      } catch (_e) {
        // Then
        expect.fail(null, null, 'handle test rejected with an error')
      }
    })
    it("passe sans supprimer lorsque la récupération de l'utilisateur est vide", async () => {
      // Given
      const token = 'tok'
      nock(issuerUrl)
        .post('/protocol/openid-connect/token', {
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret
        })
        .reply(200, { access_token: token })

      const idUser = 'id'
      nock(apiUrl).get(`/users?q=id_user:${idUser}`).reply(200, [])

      try {
        // When
        await oidcClient.deleteUserByIdUser(idUser)
      } catch (_e) {
        // Then
        expect.fail(null, null, 'handle test rejected with an error')
      }
    })
    it("echoue lorsque la suppression de l'utilisateur est en erreur", async () => {
      // Given
      const token = 'tok'
      nock(issuerUrl)
        .post('/protocol/openid-connect/token', {
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret
        })
        .reply(200, { access_token: token })

      const idUser = 'id'
      const idAuth = 'idAuth'
      nock(apiUrl)
        .get(`/users?q=id_user:${idUser}`)
        .reply(200, [{ id: idAuth }])

      nock(apiUrl).delete(`/users/${idAuth}`).reply(400)

      try {
        // When
        await oidcClient.deleteUserByIdUser(idUser)
        expect.fail(null, null, 'handle test did not reject with an error')
      } catch (e) {
        // Then
        expect(e).to.be.an.instanceOf(RuntimeException)
      }
    })
    it("passe lorsque la suppression de l'utilisateur est 404", async () => {
      // Given
      const token = 'tok'
      nock(issuerUrl)
        .post('/protocol/openid-connect/token', {
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret
        })
        .reply(200, { access_token: token })

      const idUser = 'id'
      const idAuth = 'idAuth'
      nock(apiUrl)
        .get(`/users?q=id_user:${idUser}`)
        .reply(200, [{ id: idAuth }])

      nock(apiUrl).delete(`/users/${idAuth}`).reply(404)

      try {
        // When
        await oidcClient.deleteUserByIdUser(idUser)
      } catch (_e) {
        // Then
        expect.fail(null, null, 'handle test rejected with an error')
      }
    })
    it("passe lorsque la suppression de l'utilisateur est ok", async () => {
      // Given
      const token = 'tok'
      nock(issuerUrl)
        .post('/protocol/openid-connect/token', {
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: clientSecret
        })
        .reply(200, { access_token: token })

      const idUser = 'id'
      const idAuth = 'idAuth'
      nock(apiUrl)
        .get(`/users?q=id_user:${idUser}`)
        .reply(200, [{ id: idAuth }])

      nock(apiUrl).delete(`/users/${idAuth}`).reply(200)

      try {
        // When
        await oidcClient.deleteUserByIdUser(idUser)
      } catch (_e) {
        // Then
        expect.fail(null, null, 'handle test rejected with an error')
      }
    })
  })

  describe('deleteAccount', () => {
    const apiUrl = configService.get('oidc').issuerApiUrl
    beforeEach(async () => {
      await getDatabase().cleanPG()
    })

    it("passe lorsque l'appel d'api est ok avec user jeune", async () => {
      // Given
      const idAuthentification = 'idAuth'
      const id = 'idCejJeune'
      await ConseillerSqlModel.create(unConseillerDto())
      await JeuneSqlModel.create(unJeuneDto({ id, idAuthentification }))
      nock(apiUrl).delete('/accounts/idAuth').reply(204)

      try {
        // When
        await oidcClient.deleteAccount(id)
      } catch (_e) {
        // Then
        expect.fail(null, null, 'handle test rejected with an error')
      }
    })
    it("passe lorsque l'appel d'api est ok avec user conseiller", async () => {
      // Given
      const idAuthentification = 'idAuth'
      const id = 'idCejConseiller'
      await ConseillerSqlModel.create(
        unConseillerDto({ id, idAuthentification })
      )
      nock(apiUrl).delete('/accounts/idAuth').reply(204)

      try {
        // When
        await oidcClient.deleteAccount(id)
      } catch (_e) {
        // Then
        expect.fail(null, null, 'handle test rejected with an error')
      }
    })
    it("echoue lorsque l'appel d'api est ko", async () => {
      // Given
      const idAuthentification = 'idAuth'
      const id = 'idCejJeuneKo'
      await ConseillerSqlModel.create(unConseillerDto())
      await JeuneSqlModel.create(unJeuneDto({ id, idAuthentification }))
      nock(apiUrl).delete('/accounts/idAuth').reply(500)

      let erreur: unknown
      try {
        // When
        await oidcClient.deleteAccount(id)
      } catch (e) {
        erreur = e
      }

      // Then
      expect(erreur).to.exist()
      expect(erreur).not.to.be.instanceOf(NotFoundException)
    })
  })

  describe('deleteAccountByIdAuth', () => {
    const apiUrl = configService.get('oidc').issuerApiUrl

    it("passe lorsque l'appel d'api est ok", async () => {
      // Given
      nock(apiUrl).delete('/accounts/idAuthInvite').reply(204)

      try {
        // When
        await oidcClient.deleteAccountByIdAuth('idAuthInvite')
      } catch (_e) {
        // Then
        expect.fail(null, null, 'handle test rejected with an error')
      }
    })

    it("passe (idempotence) lorsque l'appel d'api renvoie 404", async () => {
      // Given
      nock(apiUrl).delete('/accounts/idAuthInvite').reply(404)

      try {
        // When
        await oidcClient.deleteAccountByIdAuth('idAuthInvite')
      } catch (_e) {
        // Then
        expect.fail(null, null, 'handle test rejected with an error')
      }
    })

    it("echoue lorsque l'appel d'api est ko avec un code différent de 404", async () => {
      // Given
      nock(apiUrl).delete('/accounts/idAuthInvite').reply(500)

      let erreur: unknown
      try {
        // When
        await oidcClient.deleteAccountByIdAuth('idAuthInvite')
      } catch (e) {
        erreur = e
      }

      // Then
      expect(erreur).to.exist()
    })

    it("echoue lorsque l'idAuthentification est vide", async () => {
      // Given
      let erreur: unknown
      try {
        // When
        await oidcClient.deleteAccountByIdAuth('')
      } catch (e) {
        erreur = e
      }

      // Then
      expect(erreur).to.be.instanceOf(NotFoundException)
    })
  })

  describe('revoquerTokensIdp', () => {
    const apiUrl = configService.get('oidc').issuerApiUrl

    it('envoie le lot en un seul appel', async () => {
      // Given
      const scope = nock(apiUrl)
        .post('/accounts/revoquer-tokens-idp', { subs: ['sub-1', 'sub-2'] })
        .reply(204)

      // When
      await oidcClient.revoquerTokensIdp(['sub-1', 'sub-2'])

      // Then
      expect(scope.isDone()).to.be.true()
    })

    it("n'appelle pas connect pour un lot vide", async () => {
      // Given
      const scope = nock(apiUrl)
        .post('/accounts/revoquer-tokens-idp')
        .reply(204)

      // When
      await oidcClient.revoquerTokensIdp([])

      // Then
      expect(scope.isDone()).to.be.false()
      nock.cleanAll()
    })

    it("echoue lorsque l'appel d'api est ko", async () => {
      // Given
      nock(apiUrl).post('/accounts/revoquer-tokens-idp').reply(500)

      // When
      const promesse = oidcClient.revoquerTokensIdp(['sub-1'])

      // Then
      await expect(promesse).to.be.rejectedWith(Error)
    })
  })
})
