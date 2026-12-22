import { expect } from 'chai'
import * as sinon from 'sinon'
import axios, { AxiosError, AxiosResponse } from 'axios'
import { attachExternalApiLogger } from 'src/utils/external-api-logger.service'

type EmitArgs = ['info' | 'error', Record<string, unknown>, string]

describe('attachExternalApiLogger', () => {
  let emit: sinon.SinonSpy<EmitArgs>

  beforeEach(() => {
    emit = sinon.spy() as sinon.SinonSpy<EmitArgs>
  })

  describe('appel sortant success', () => {
    it('emit info "external_api_call" avec event/http/url ECS et durée', async () => {
      const instance = axios.create()
      instance.defaults.adapter = (config): Promise<AxiosResponse> =>
        Promise.resolve({
          status: 200,
          statusText: 'OK',
          data: { ok: true },
          headers: {},
          config
        })

      attachExternalApiLogger(instance, emit, () => false)

      await instance.get('https://api.example.com/foo/bar')

      expect(emit.calledOnce).to.equal(true)
      const [level, obj, msg] = emit.firstCall.args
      expect(level).to.equal('info')
      expect(msg).to.equal('external_api_call')
      expect(obj.event).to.deep.include({
        action: 'external_api_call',
        outcome: 'success'
      })
      expect((obj.event as { duration: number }).duration).to.be.a('number')
      expect(obj.http).to.deep.equal({
        request: { method: 'GET' },
        response: { status_code: 200 }
      })
      expect(obj.url).to.deep.equal({
        path: '/foo/bar',
        domain: 'api.example.com'
      })
      expect(obj.error).to.equal(undefined)
    })
  })

  describe('appel sortant failure 4xx', () => {
    it('emit info (échec géré) ECS avec error.* et http.response.body.content', async () => {
      const instance = axios.create()
      const axiosError = Object.assign(new Error('boom'), {
        name: 'AxiosError',
        isAxiosError: true,
        response: {
          status: 401,
          statusText: 'Unauthorized',
          data: { code: 'INVALID_TOKEN', message: 'token expiré' },
          headers: {},
          config: {
            method: 'get',
            url: 'https://api.example.com/secret'
          }
        },
        config: {
          method: 'get',
          url: 'https://api.example.com/secret',
          headers: {}
        },
        toJSON: (): Record<string, unknown> => ({})
      }) as unknown as AxiosError
      instance.defaults.adapter = sinon.stub().rejects(axiosError)

      attachExternalApiLogger(instance, emit, () => false)

      try {
        await instance.get('https://api.example.com/secret')
      } catch {
        // attendu
      }

      expect(emit.calledOnce).to.equal(true)
      const [level, obj] = emit.firstCall.args
      // 4xx = échec géré → info/failure (5xx + réseau → error, cf. isCrash)
      expect(level).to.equal('info')
      expect(obj.event).to.deep.include({
        action: 'external_api_call',
        outcome: 'failure'
      })
      expect(obj.http).to.deep.equal({
        request: { method: 'GET' },
        response: {
          status_code: 401,
          body: { content: '{"code":"INVALID_TOKEN","message":"token expiré"}' }
        }
      })
      expect(obj.error).to.deep.include({
        type: 'AxiosError',
        message: 'boom'
      })
      expect((obj.error as { stack_trace?: string }).stack_trace).to.be.a(
        'string'
      )
    })

    it('tronque le body de réponse au-delà de la limite', async () => {
      const instance = axios.create()
      const longBody = 'x'.repeat(5000)
      const axiosError = Object.assign(new Error('boom'), {
        name: 'AxiosError',
        isAxiosError: true,
        response: {
          status: 500,
          statusText: 'Internal Server Error',
          data: longBody,
          headers: {},
          config: { method: 'get', url: 'https://api.example.com/big' }
        },
        config: {
          method: 'get',
          url: 'https://api.example.com/big',
          headers: {}
        },
        toJSON: (): Record<string, unknown> => ({})
      }) as unknown as AxiosError
      instance.defaults.adapter = sinon.stub().rejects(axiosError)

      attachExternalApiLogger(instance, emit, () => false)

      try {
        await instance.get('https://api.example.com/big')
      } catch {
        // attendu
      }

      const [, obj] = emit.firstCall.args
      const body = (obj.http as { response: { body: { content: string } } })
        .response.body.content
      expect(body.endsWith('...[truncated]')).to.equal(true)
      expect(body.length).to.equal(4096 + '...[truncated]'.length)
    })
  })

  describe('appel sortant network failure (sans response)', () => {
    it('emit error.* ECS sans http.response', async () => {
      const instance = axios.create()
      const netError = Object.assign(new Error('ENOTFOUND'), {
        name: 'AxiosError',
        isAxiosError: true,
        code: 'ENOTFOUND',
        config: {
          method: 'get',
          url: 'https://nope.invalid/x',
          headers: {}
        },
        toJSON: (): Record<string, unknown> => ({})
      }) as unknown as AxiosError
      instance.defaults.adapter = sinon.stub().rejects(netError)

      attachExternalApiLogger(instance, emit, () => false)

      try {
        await instance.get('https://nope.invalid/x')
      } catch {
        // attendu
      }

      const [level, obj] = emit.firstCall.args
      expect(level).to.equal('error')
      expect(obj.http).to.deep.equal({ request: { method: 'GET' } })
      expect(obj.url).to.deep.equal({
        path: '/x',
        domain: 'nope.invalid'
      })
      expect(obj.error).to.deep.include({
        type: 'AxiosError',
        message: 'ENOTFOUND',
        code: 'ENOTFOUND'
      })
    })
  })

  describe('claims du Bearer JWT', () => {
    const encode = (value: unknown): string =>
      Buffer.from(JSON.stringify(value)).toString('base64url')
    const jwt = (payload: unknown): string =>
      `${encode({ alg: 'RS256' })}.${encode(payload)}.signature`

    const appeler = async (
      status: number,
      authorization?: string
    ): Promise<Record<string, unknown>> => {
      const instance = axios.create()
      instance.defaults.adapter = (config): Promise<AxiosResponse> =>
        Promise.resolve({
          status,
          statusText: '',
          data: undefined,
          headers: {},
          config
        })
      attachExternalApiLogger(instance, emit, () => false)

      await instance.get('https://api.i-milo.fr/api-sessions/sessions', {
        headers: authorization ? { Authorization: authorization } : {}
      })

      return emit.firstCall.args[1]
    }

    it('logge iss, azp, exp, iat et la présence de preferred_username sur échec, jamais le token', async () => {
      // Given
      const token = jwt({
        iss: 'https://sso.i-milo.fr/realms/sim',
        azp: 'pass-emploi',
        exp: 1793369431,
        iat: 1793369131,
        preferred_username: 'jeune.milo',
        sub: 'id-sub'
      })

      // When
      const obj = await appeler(400, `Bearer ${token}`)

      // Then
      expect(obj.jwt).to.deep.equal({
        iss: 'https://sso.i-milo.fr/realms/sim',
        azp: 'pass-emploi',
        exp: '2026-10-30T14:10:31.000Z',
        iat: '2026-10-30T14:05:31.000Z',
        has_preferred_username: true
      })
      expect(JSON.stringify(obj)).not.to.include(token)
      expect(JSON.stringify(obj)).not.to.include('jeune.milo')
    })

    it("n'ajoute rien sur succès", async () => {
      // When
      const obj = await appeler(200, `Bearer ${jwt({ iss: 'idp' })}`)

      // Then
      expect(obj.jwt).to.equal(undefined)
    })

    const headersInexploitables: Array<[string, string | undefined]> = [
      ['absent', undefined],
      ['Basic', 'Basic dXNlcjpwYXNz'],
      ['Bearer opaque', 'Bearer abc123'],
      ['payload non base64 JSON', 'Bearer a.%%%.c'],
      ['payload JSON non objet', `Bearer ${jwt(42)}`],
      ['Bearer sans token', 'Bearer'],
      ['exp hors plage', `Bearer ${jwt({ exp: 1e20 })}`]
    ]
    headersInexploitables.forEach(([cas, authorization]) => {
      it(`ne plante pas et n'ajoute pas de claims (${cas})`, async () => {
        // When
        const obj = await appeler(400, authorization)

        // Then
        expect(obj.event).to.deep.include({ outcome: 'failure' })
        expect(obj.jwt).to.equal(undefined)
      })
    })
  })

  describe('headers de diagnostic de la réponse partenaire', () => {
    const appeler = async (
      status: number,
      headers: AxiosResponse['headers']
    ): Promise<Record<string, unknown>> => {
      const instance = axios.create()
      instance.defaults.adapter = (config): Promise<AxiosResponse> => {
        const response: AxiosResponse = {
          status,
          statusText: '',
          data: undefined,
          headers,
          config
        }
        return status >= 400
          ? Promise.reject(
              new AxiosError(
                'échec',
                AxiosError.ERR_BAD_REQUEST,
                config,
                undefined,
                response
              )
            )
          : Promise.resolve(response)
      }
      attachExternalApiLogger(instance, emit, () => false)

      await instance
        .get('https://api.francetravail.io/rome/fiches')
        .catch(() => undefined)

      return emit.firstCall.args[1]
    }

    it('pose http.response.retry_after sur un 429', async () => {
      // When
      const obj = await appeler(429, { 'retry-after': '1' })

      // Then
      expect(obj.http).to.deep.equal({
        request: { method: 'GET' },
        response: { status_code: 429, retry_after: '1' }
      })
    })

    it('pose http.response.www_authenticate sur un 401', async () => {
      // Given
      const wwwAuthenticate = 'Bearer error="invalid_token"'

      // When
      const obj = await appeler(401, { 'www-authenticate': wwwAuthenticate })

      // Then
      expect(obj.http).to.deep.equal({
        request: { method: 'GET' },
        response: { status_code: 401, www_authenticate: wwwAuthenticate }
      })
    })

    it("n'ajoute rien sur succès, même avec un retry-after", async () => {
      // When
      const obj = await appeler(200, { 'retry-after': '1' })

      // Then
      expect(obj.http).to.deep.equal({
        request: { method: 'GET' },
        response: { status_code: 200 }
      })
    })

    it("n'ajoute aucune des deux clés sur un échec sans ces headers", async () => {
      // When
      const obj = await appeler(429, { 'content-type': 'application/json' })

      // Then
      expect(obj.http).to.deep.equal({
        request: { method: 'GET' },
        response: { status_code: 429 }
      })
    })
  })

  describe('appel sortant transport failure sur status 200', () => {
    it('emit error/failure quand axios rejette malgré un status < 400 (body tronqué)', async () => {
      const instance = axios.create()
      const abortError = Object.assign(new Error('aborted'), {
        name: 'Error',
        isAxiosError: true,
        code: 'ECONNRESET',
        config: {
          method: 'get',
          url: 'https://api.i-milo.fr/dossiers/1',
          headers: {}
        },
        response: { status: 200, data: undefined },
        toJSON: (): Record<string, unknown> => ({})
      }) as unknown as AxiosError
      instance.defaults.adapter = sinon.stub().rejects(abortError)

      attachExternalApiLogger(instance, emit, () => false)

      try {
        await instance.get('https://api.i-milo.fr/dossiers/1')
      } catch {
        // attendu
      }

      const [level, obj] = emit.firstCall.args
      // status 200 mais err présent = panne de transport → error, pas info
      expect(level).to.equal('error')
      expect(obj.event).to.deep.include({
        action: 'external_api_call',
        outcome: 'failure'
      })
      expect(obj.http).to.deep.include({
        response: { status_code: 200 }
      })
      expect(obj.error).to.deep.include({
        type: 'Error',
        message: 'aborted',
        code: 'ECONNRESET'
      })
    })
  })
})
