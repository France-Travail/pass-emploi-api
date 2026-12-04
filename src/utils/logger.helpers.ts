import { ValidationError } from '@nestjs/common'
import { IncomingMessage } from 'node:http'
import { DatabaseError } from 'sequelize'
import { ipClientDepuisForwarded } from '../config/configuration'
import { Authentification } from '../domain/authentification'
import { RequeteJournalisee } from '../infrastructure/monitoring/requete-journalisee.guard'
import type { RequeteRefuseeParLeRateLimit } from '../infrastructure/rate-limit/rate-limit.guard'
import { resoudreIpClient } from './resoudre-ip-client'

const REQ_HEADERS_WHITELIST = [
  'user-agent',
  'x-real-ip',
  'x-platform',
  'x-appversion',
  'x-installationid',
  'x-correlationid'
]

const pickHeaders = (
  headers: Record<string, string | string[] | undefined>,
  whitelist: string[]
): Record<string, string | string[]> => {
  const out: Record<string, string | string[]> = {}
  for (const key of whitelist) {
    const value = headers[key]
    if (value !== undefined) out[key] = value
  }
  return out
}

export const pinoSerializers = {
  req: (req: {
    id: string
    method: string
    url: string
    query: Record<string, unknown>
    headers: Record<string, string | string[] | undefined>
    socket?: { remoteAddress?: string }
  }): Record<string, unknown> => ({
    id: req.id,
    method: req.method,
    url: req.url,
    query: req.query,
    headers: pickHeaders(req.headers, REQ_HEADERS_WHITELIST),
    client_ip: resoudreIpClient(
      {
        headers: req.headers,
        socket: req.socket ?? { remoteAddress: undefined }
      },
      ipClientDepuisForwarded()
    )
  }),
  res: (res: { statusCode: number }): { statusCode: number } => ({
    statusCode: res.statusCode
  }),
  // Serializer universel : ne garde que les champs ECS error.*, drop tout le
  // reste (notamment err.config.{headers,data,params}, err.response.data,
  // err.request._currentRequest, err.config.transitional, agent.sockets, etc.
  // d'AxiosError qui polluent ES et fuitent Bearer/api-keys/PII).
  err: (err: Error & { code?: string }): Record<string, unknown> => ({
    type: err.name,
    message: err.message,
    stack_trace: err.stack,
    ...(err.code && { code: err.code })
  })
}

export const isPlainObject = (
  value: unknown
): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// Deep merge utilisé comme mixinMergeStrategy pino : sans ça pino fait un
// shallow merge entre mixin et payload du log, ce qui écrase intégralement
// les blocs ECS nested (ex: http.request.id du mixin perdu sur les logs
// external_api_call qui posent http.request.method côté payload).
const deepMerge = (
  target: Record<string, unknown>,
  source: Record<string, unknown>
): Record<string, unknown> => {
  for (const key of Object.keys(source)) {
    const sourceValue = source[key]
    const targetValue = target[key]
    if (isPlainObject(sourceValue) && isPlainObject(targetValue)) {
      target[key] = deepMerge({ ...targetValue }, sourceValue)
    } else {
      target[key] = sourceValue
    }
  }
  return target
}

export const mixinMergeStrategy = (
  mergeObject: Record<string, unknown>,
  mixinObject: Record<string, unknown>
): Record<string, unknown> => deepMerge({ ...mixinObject }, mergeObject)

// Une clé est sensible si son nom (insensible à la casse) contient un de ces
// fragments : couvre toutes les variantes sans les énumérer (subject_token,
// access_token, client_secret...). Volontairement pas `code`/`key` : ils
// collisionnent avec des champs métier (code d'une démarche...).
const SENSITIVE_KEY_PATTERNS = [
  'password',
  'pwd',
  'token',
  'secret',
  'authorization',
  'bearer',
  'api_key',
  'apikey',
  'credential',
  'jeton'
]

export const isSensitiveKey = (key: string): boolean => {
  const lower = key.toLowerCase()
  return SENSITIVE_KEY_PATTERNS.some(pattern => lower.includes(pattern))
}

const BODY_MAX_LENGTH = 4096

const truncateBody = (str: string): string =>
  str.length > BODY_MAX_LENGTH
    ? str.slice(0, BODY_MAX_LENGTH) + '...[truncated]'
    : str

// Masque récursivement les valeurs des clés sensibles (secrets/credentials).
// La PII "ordinaire" n'est pas masquable par clé : assumée, d'où le logging
// sur échec uniquement.
const redactDeep = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(redactDeep)
  if (isPlainObject(value)) {
    const out: Record<string, unknown> = {}
    for (const [key, val] of Object.entries(value)) {
      out[key] = isSensitiveKey(key) ? '[Redacted]' : redactDeep(val)
    }
    return out
  }
  return value
}

const isStream = (value: object): boolean =>
  typeof (value as { pipe?: unknown }).pipe === 'function'

const serializeUrlSearchParams = (
  value: URLSearchParams
): string | undefined => {
  const redacted = new URLSearchParams()
  let empty = true
  value.forEach((v, k) => {
    empty = false
    redacted.append(k, isSensitiveKey(k) ? '[Redacted]' : v)
  })
  return empty ? undefined : truncateBody(redacted.toString())
}

const FORM_URLENCODED_RE = /^[\w.%+-]+=[^&\s]*(&[\w.%+-]+=[^&\s]*)*$/

const serializeString = (value: string): string | undefined => {
  if (value.length === 0) return undefined
  try {
    return serializeBodyForLog(JSON.parse(value))
  } catch {
    if (FORM_URLENCODED_RE.test(value)) {
      return serializeBodyForLog(new URLSearchParams(value))
    }
    return truncateBody(value)
  }
}

const serializeArrayOrObject = (
  value: unknown[] | Record<string, unknown>
): string | undefined => {
  const isEmpty = Array.isArray(value)
    ? value.length === 0
    : Object.keys(value).length === 0
  if (isEmpty) return undefined
  try {
    return truncateBody(JSON.stringify(redactDeep(value)))
  } catch {
    return undefined
  }
}

// Sérialise un body de requête pour le log : JSON, form-urlencoded ou
// URLSearchParams, clés sensibles masquées, tronqué. undefined si vide.
export const serializeBodyForLog = (value: unknown): string | undefined => {
  if (value === undefined || value === null) return undefined
  if (Buffer.isBuffer(value)) return '[binary]'
  if (typeof value === 'string') return serializeString(value)
  if (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  ) {
    return truncateBody(value.toString())
  }
  if (typeof value !== 'object') return undefined // symbol, function : non loggable
  if (isStream(value)) return '[stream]'
  if (value instanceof URLSearchParams) return serializeUrlSearchParams(value)
  if (Array.isArray(value) || isPlainObject(value)) {
    return serializeArrayOrObject(value)
  }
  // Objet non-plain (Date, classe custom...) : JSON.stringify pour éviter le
  // fallback "[object Object]" de String().
  try {
    return truncateBody(JSON.stringify(value))
  } catch {
    return undefined
  }
}

export function aplatirErreursDeValidation(
  erreurs: ValidationError[],
  cheminParent?: string
): Array<Pick<ValidationError, 'property' | 'constraints'>> {
  return erreurs.flatMap(erreur => {
    const chemin = cheminParent
      ? `${cheminParent}.${erreur.property}`
      : erreur.property
    const contraintesDuNoeud = erreur.constraints
      ? [{ property: chemin, constraints: erreur.constraints }]
      : []
    return [
      ...contraintesDuNoeud,
      ...aplatirErreursDeValidation(erreur.children ?? [], chemin)
    ]
  })
}

const requestHttpFragment = (
  req: IncomingMessage,
  includeBody: boolean
): Record<string, unknown> | undefined => {
  const route = (req as RequeteJournalisee).httpRoute
  const content = includeBody
    ? serializeBodyForLog((req as { body?: unknown }).body)
    : undefined
  if (!route && !content) return undefined
  return {
    http: {
      ...(route && { route }),
      ...(content && { request: { body: { content } } })
    }
  }
}

export const customLogLevel = (
  req: IncomingMessage & RequeteRefuseeParLeRateLimit,
  res: { statusCode: number },
  err?: Error
): 'info' | 'error' | 'silent' => {
  if (res.statusCode === 429 && req.refuseeParLeRateLimit) return 'silent'
  if (err || !res.statusCode || res.statusCode >= 500) return 'error'
  return 'info'
}

// L'outcome d'une requête est le verdict du SLO de son parcours. Le 401 relève
// des SLO d'authentification.
// Le 422 du parcours authentification est un refus de connexion métier
// (utilisateur inconnu, autre structure, migration) : il se suit sur le
// login_failed de connect, pas sur la disponibilité.
// TODO: compter le 403 en échec une fois corrigés les appels refusés des apps
// et du web.
const estUnEchecDuParcours = (
  req: IncomingMessage,
  statusCode: number
): boolean => {
  if (!statusCode) return true
  if (statusCode < 400 || [401, 403].includes(statusCode)) return false
  const { userJourney } = req as RequeteJournalisee
  return !(statusCode === 422 && userJourney === 'authentification')
}

export const toEcsUser = (
  utilisateur: Authentification.Utilisateur
): Record<string, unknown> => ({
  id: utilisateur.id,
  type: utilisateur.type,
  structure: utilisateur.profil.structure,
  dispositif: utilisateur.profil.dispositif
})

type RequeteAuthentifiee = IncomingMessage &
  RequeteJournalisee & {
    authenticated?: { utilisateur: Authentification.Utilisateur }
  }

// Lu sur la requête et non dans le contexte du mixin : ce contexte manque aux
// réponses en erreur (refus des guards, exceptions).
const contexteDeLaRequete = (req: IncomingMessage): Record<string, unknown> => {
  const { userJourney, authenticated } = req as RequeteAuthentifiee
  return {
    ...(userJourney && { labels: { user_journey: userJourney } }),
    ...(authenticated && { user: toEcsUser(authenticated.utilisateur) })
  }
}

export const buildCustomSuccessObject =
  (isDebugEnabled: () => boolean) =>
  (
    req: IncomingMessage,
    res: { statusCode: number },
    val: Record<string, unknown>
  ): Record<string, unknown> => {
    const outcome = estUnEchecDuParcours(req, res.statusCode)
      ? 'failure'
      : 'success'
    const includeBody = outcome === 'failure' || isDebugEnabled()
    return {
      ...val,
      ...contexteDeLaRequete(req),
      event: { action: 'request_completed', outcome },
      ...requestHttpFragment(req, includeBody)
    }
  }

export const customErrorObject = (
  req: IncomingMessage,
  _res: unknown,
  _err: Error,
  val: Record<string, unknown>
): Record<string, unknown> => ({
  ...val,
  ...contexteDeLaRequete(req),
  event: { action: 'request_failed', outcome: 'failure' },
  ...requestHttpFragment(req, true)
})

export interface LogError {
  message: string
  err: Error
}

export function buildError(message: string, error: Error): LogError {
  return {
    message,
    err: error
  }
}

// Conversion d'une erreur vers le format ECS error.{type,message,stack_trace}.
// Gère cinq shapes : erreur Sequelize (détail et code Postgres, sans sql ni
// parameters qui portent les données de la requête), Error JS (handlers
// job/exception), DomainError (Result.failure code/message[,reason]),
// SuiviJob.erreur ({ message, stack } sans classe), valeur inconnue.
export function toEcsError(error: unknown): Record<string, unknown> {
  if (error instanceof DatabaseError) {
    const { code, detail } = error.parent as { code?: string; detail?: string }
    return {
      type: error.name,
      message: detail ? `${error.message} : ${detail}` : error.message,
      ...(code && { code }),
      ...(error.stack && { stack_trace: error.stack })
    }
  }
  if (error instanceof Error) {
    return {
      type: error.name,
      message: error.message,
      ...(error.stack && { stack_trace: error.stack })
    }
  }
  if (
    error &&
    typeof error === 'object' &&
    'code' in error &&
    'message' in error
  ) {
    // `reason` (ex. NonTraitableError) détaille un `code`/`type` générique
    // identique pour tous les cas (cf. NON_TRAITABLE masquant type/structure/
    // email invalide...) : sans lui, Kibana ne distingue pas les causes.
    const reason = 'reason' in error ? error.reason : undefined
    return {
      type: String(error.code),
      message: String(error.message),
      ...(reason !== undefined && { reason: String(reason) })
    }
  }
  if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    // Un job qui échoue sans lever d'exception remonte son erreur sous cette
    // forme : sans ce cas, Kibana affichait « [object Object] »
    const stack = 'stack' in error ? error.stack : undefined
    return {
      type: 'Error',
      message: error.message,
      ...(typeof stack === 'string' && stack && { stack_trace: stack })
    }
  }
  return { type: 'Unknown', message: String(error) }
}

// Extrait un http.response.status_code ECS quand le DomainError en porte un
// (ex. ErreurHttp) — sinon le statusCode reste invisible en Kibana, caché
// derrière un error.type générique identique pour tous les cas (cf. ERREUR_HTTP
// masquant timeout/504 vs échec partenaire/502).
function toEcsHttpResponse(
  error: unknown
): Record<string, unknown> | undefined {
  if (
    error &&
    typeof error === 'object' &&
    'statusCode' in error &&
    typeof (error as { statusCode: unknown }).statusCode === 'number'
  ) {
    return {
      http: {
        response: { status_code: (error as { statusCode: number }).statusCode }
      }
    }
  }
  return undefined
}

interface MinimalLogger {
  info: (obj: Record<string, unknown>, msg: string) => void
  error: (obj: Record<string, unknown>, msg: string) => void
}

// Émet le log `handler_executed` partagé par les 3 base classes CQRS
// (command/query/job). Centralise le format ECS : outcome, level, duration,
// optionnellement error et champs additionnels (ex: labels.job_type).
export function emitHandlerExecuted(
  logger: MinimalLogger,
  params: {
    context: string
    startNs: bigint
    error?: unknown
    failed?: boolean
    extra?: Record<string, unknown>
  }
): void {
  const { context, startNs, error, failed, extra } = params
  const isFailure = error !== undefined || failed === true
  const level: 'info' | 'error' = error instanceof Error ? 'error' : 'info'
  logger[level](
    {
      context,
      event: {
        action: 'handler_executed',
        outcome: isFailure ? 'failure' : 'success',
        duration: Number(process.hrtime.bigint() - startNs)
      },
      ...extra,
      ...(error !== undefined && { error: toEcsError(error) }),
      ...toEcsHttpResponse(error)
    },
    'handler_executed'
  )
}
