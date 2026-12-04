import { expect } from 'chai'
import { IncomingMessage } from 'node:http'
import { Authentification } from 'src/domain/authentification'
import { Profil } from 'src/domain/profil'
import { buildCustomSuccessObject } from 'src/utils/logger.helpers'
import { pinoHttpOptions, pinoSerializers } from 'src/utils/logger.module'
import { unUtilisateurJeune } from '../fixtures/authentification.fixture'
import { unProfilFT } from '../fixtures/profil.fixture'

describe('logger.module — pinoHttpOptions', () => {
  const req = {} as IncomingMessage

  describe('customLogLevel', () => {
    it('5xx → error', () => {
      expect(pinoHttpOptions.customLogLevel(req, { statusCode: 500 })).to.equal(
        'error'
      )
    })
    it('exception → error (même si statusCode < 500)', () => {
      expect(
        pinoHttpOptions.customLogLevel(req, { statusCode: 200 }, new Error('x'))
      ).to.equal('error')
    })
    it("4xx → info (la requête est traitée correctement, l'erreur vient du client)", () => {
      expect(pinoHttpOptions.customLogLevel(req, { statusCode: 401 })).to.equal(
        'info'
      )
    })
    it('2xx/3xx → info', () => {
      expect(pinoHttpOptions.customLogLevel(req, { statusCode: 200 })).to.equal(
        'info'
      )
    })
    it('aborted (statusCode null) → error', () => {
      expect(
        pinoHttpOptions.customLogLevel(req, {
          statusCode: null as unknown as number
        })
      ).to.equal('error')
    })
  })

  describe('messages ECS', () => {
    it('customSuccessMessage retourne "request_completed"', () => {
      expect(pinoHttpOptions.customSuccessMessage()).to.equal(
        'request_completed'
      )
    })
    it('customErrorMessage retourne "request_failed"', () => {
      expect(pinoHttpOptions.customErrorMessage()).to.equal('request_failed')
    })
  })

  describe('customSuccessObject / customErrorObject', () => {
    it('2xx injecte outcome=success', () => {
      const result = pinoHttpOptions.customSuccessObject(
        req,
        { statusCode: 200 },
        { foo: 1 }
      )
      expect(result).to.deep.include({
        foo: 1,
        event: { action: 'request_completed', outcome: 'success' }
      })
    })
    it('4xx injecte outcome=failure (erreur client, log.level reste info)', () => {
      const result = pinoHttpOptions.customSuccessObject(
        req,
        { statusCode: 404 },
        { foo: 1 }
      )
      expect(result).to.deep.include({
        event: { action: 'request_completed', outcome: 'failure' }
      })
    })
    it("401 injecte outcome=success : l'authentification a ses propres SLO", () => {
      const result = pinoHttpOptions.customSuccessObject(
        req,
        { statusCode: 401 },
        { foo: 1 }
      )
      expect(result).to.deep.include({
        event: { action: 'request_completed', outcome: 'success' }
      })
    })
    it('403 injecte outcome=success tant que les appels refusés des apps ne sont pas corrigés', () => {
      const result = pinoHttpOptions.customSuccessObject(
        req,
        { statusCode: 403 },
        { foo: 1 }
      )
      expect(result).to.deep.include({
        event: { action: 'request_completed', outcome: 'success' }
      })
    })
    it('422 du parcours authentification injecte outcome=success : refus de connexion métier', () => {
      const requeteAuthentification = {
        userJourney: 'authentification'
      } as unknown as IncomingMessage
      const result = pinoHttpOptions.customSuccessObject(
        requeteAuthentification,
        { statusCode: 422 },
        {}
      )
      expect(result).to.deep.include({
        event: { action: 'request_completed', outcome: 'success' }
      })
    })
    it("422 d'un autre parcours injecte outcome=failure", () => {
      const requeteAutreParcours = {
        userJourney: 'sessions_milo'
      } as unknown as IncomingMessage
      const result = pinoHttpOptions.customSuccessObject(
        requeteAutreParcours,
        { statusCode: 422 },
        {}
      )
      expect(result).to.deep.include({
        event: { action: 'request_completed', outcome: 'failure' }
      })
    })
    it('aborted (statusCode null) injecte outcome=failure', () => {
      const result = pinoHttpOptions.customSuccessObject(
        req,
        { statusCode: null as unknown as number },
        { foo: 1 }
      )
      expect(result).to.deep.include({
        event: { action: 'request_completed', outcome: 'failure' }
      })
    })
    describe('contexte lu sur la requête', () => {
      const requeteAuthentifiee = {
        userJourney: 'accueil_jeune_france_travail',
        authenticated: {
          utilisateur: unUtilisateurJeune({ profil: unProfilFT() })
        }
      } as unknown as IncomingMessage
      const contexteAttendu = {
        labels: { user_journey: 'accueil_jeune_france_travail' },
        user: {
          id: 'ABCDE',
          type: Authentification.Type.JEUNE,
          structure: Profil.Structure.FRANCE_TRAVAIL,
          dispositif: Profil.Dispositif.CEJ
        }
      }

      it("request_completed porte le parcours et l'utilisateur de la requête", () => {
        const result = pinoHttpOptions.customSuccessObject(
          requeteAuthentifiee,
          { statusCode: 404 },
          {}
        )
        expect(result).to.deep.include(contexteAttendu)
      })
      it("request_failed porte le parcours et l'utilisateur de la requête", () => {
        const result = pinoHttpOptions.customErrorObject(
          requeteAuthentifiee,
          {},
          new Error('boom'),
          {}
        )
        expect(result).to.deep.include(contexteAttendu)
      })
      it("ne pose ni parcours ni utilisateur quand la requête n'en porte pas", () => {
        const result = pinoHttpOptions.customSuccessObject(
          req,
          { statusCode: 401 },
          {}
        )
        expect(result).not.to.have.any.keys('labels', 'user')
      })
    })
    it('error injecte event.action=request_failed et outcome=failure', () => {
      const result = pinoHttpOptions.customErrorObject(
        req,
        {},
        new Error('boom'),
        { foo: 1 }
      )
      expect(result).to.deep.include({
        foo: 1,
        event: { action: 'request_failed', outcome: 'failure' }
      })
    })
  })

  describe('http.route', () => {
    const reqAvecRoute = (body?: unknown): IncomingMessage =>
      ({
        httpRoute: '/jeunes/:idJeune/actions',
        body
      }) as unknown as IncomingMessage

    it('request_completed porte la route du handler', () => {
      const result = pinoHttpOptions.customSuccessObject(
        reqAvecRoute(),
        { statusCode: 200 },
        {}
      )
      expect(result.http).to.deep.equal({ route: '/jeunes/:idJeune/actions' })
    })
    it("request_completed n'a pas de http.route quand aucun handler n'a répondu", () => {
      const reqTraverseeParUnMiddleware = {
        route: { path: '/{*path}' }
      } as unknown as IncomingMessage
      const result = pinoHttpOptions.customSuccessObject(
        reqTraverseeParUnMiddleware,
        { statusCode: 404 },
        {}
      )
      expect(result.http).to.equal(undefined)
    })
    it('request_completed en succès hors debug porte la route sans le body', () => {
      const result = buildCustomSuccessObject(() => false)(
        reqAvecRoute({ titre: 'x' }),
        { statusCode: 200 },
        {}
      )
      expect(result.http).to.deep.equal({ route: '/jeunes/:idJeune/actions' })
    })
    it('request_completed en échec garde la route et le body sous http', () => {
      const result = pinoHttpOptions.customSuccessObject(
        reqAvecRoute({ titre: 'x' }),
        { statusCode: 400 },
        {}
      )
      expect(result.http).to.deep.equal({
        route: '/jeunes/:idJeune/actions',
        request: { body: { content: '{"titre":"x"}' } }
      })
    })
    it('request_failed porte la route du handler', () => {
      const result = pinoHttpOptions.customErrorObject(
        reqAvecRoute(),
        {},
        new Error('boom'),
        {}
      )
      expect(result.http).to.deep.equal({ route: '/jeunes/:idJeune/actions' })
    })
    it('request_failed garde la route et le body sous http', () => {
      const result = pinoHttpOptions.customErrorObject(
        reqAvecRoute({ titre: 'x' }),
        {},
        new Error('boom'),
        {}
      )
      expect(result.http).to.deep.equal({
        route: '/jeunes/:idJeune/actions',
        request: { body: { content: '{"titre":"x"}' } }
      })
    })
  })

  describe('serializer req', () => {
    it('whitelist les headers et drop les autres', () => {
      const serialized = pinoSerializers.req({
        id: 'rid',
        method: 'GET',
        url: '/x',
        query: {},
        headers: {
          'user-agent': 'Mozilla',
          'x-real-ip': '1.2.3.4',
          'x-platform': 'ios',
          cookie: 'session=abc',
          'sec-fetch-mode': 'cors',
          host: 'api.example.com'
        }
      })
      expect(serialized).to.deep.equal({
        id: 'rid',
        method: 'GET',
        url: '/x',
        query: {},
        headers: {
          'user-agent': 'Mozilla',
          'x-real-ip': '1.2.3.4',
          'x-platform': 'ios'
        },
        client_ip: '1.2.3.4'
      })
    })

    it("pose l'IP client lue dans Forwarded plutôt que x-real-ip", () => {
      const serialized = pinoSerializers.req({
        id: 'rid',
        method: 'GET',
        url: '/x',
        query: {},
        headers: {
          forwarded: 'for=86.195.150.131',
          'x-real-ip': '95.111.137.7'
        }
      })
      expect(serialized.client_ip).to.equal('86.195.150.131')
    })

    it("se replie sur l'adresse distante sans Forwarded ni x-real-ip", () => {
      const serialized = pinoSerializers.req({
        id: 'rid',
        method: 'GET',
        url: '/x',
        query: {},
        headers: {},
        remoteAddress: '10.0.0.1'
      })
      expect(serialized.client_ip).to.equal('10.0.0.1')
    })

    it("est branché sur pino-http, sinon les logs de requête n'ont ni client_ip ni whitelist", () => {
      expect(pinoHttpOptions.serializers.req).to.equal(pinoSerializers.req)
    })
  })

  describe('serializer res', () => {
    it('ne garde que statusCode', () => {
      expect(pinoSerializers.res({ statusCode: 200 })).to.deep.equal({
        statusCode: 200
      })
    })
  })

  describe('serializer err', () => {
    it('ne garde que type/message/stack_trace pour une Error simple', () => {
      const err = new Error('boom')
      const serialized = pinoSerializers.err(err)
      expect(serialized).to.deep.equal({
        type: 'Error',
        message: 'boom',
        stack_trace: err.stack
      })
    })

    it('inclut code quand présent', () => {
      const err = Object.assign(new Error('ECONNREFUSED'), {
        code: 'ECONNREFUSED'
      })
      const serialized = pinoSerializers.err(err)
      expect(serialized).to.include({ code: 'ECONNREFUSED' })
    })

    it('drop config/request/response/isAxiosError sur une AxiosError-like', () => {
      const axiosLike = Object.assign(new Error('Request failed'), {
        name: 'AxiosError',
        isAxiosError: true,
        config: {
          headers: {
            Authorization: 'Bearer secret',
            'X-Gravitee-Api-Key': 'k'
          },
          data: '{"password":"x"}',
          url: 'https://api.i-milo.fr/x'
        },
        response: { status: 401, data: { token: 'leaked' } },
        request: { _currentRequest: { agent: { sockets: {} } } }
      })
      const serialized = pinoSerializers.err(axiosLike)
      expect(serialized).to.have.keys('type', 'message', 'stack_trace')
      expect(serialized).to.not.have.any.keys(
        'config',
        'response',
        'request',
        'isAxiosError'
      )
    })
  })
})
