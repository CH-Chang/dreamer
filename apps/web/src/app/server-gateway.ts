import {
  createGateway,
  DomainError,
  type DomainErrorCode,
  type Language,
  type SecondStepMethod,
  type SecondStepRequest,
  type User,
} from '@dreamer/core'
import { bindNonce, signRequest } from '@dreamer/core/signing'
import type { PasskeyAnswer, PasskeyRequest } from '../platform/passkeys'
import { deviceSession } from '../platform/native/device-session'
import { sessionCredentials, type Credentials, type IssuedCredentials } from '../platform/session-credentials'
import { isDomainError, RequestError, SecondStepError } from '../shared/errors'
import { useConnection } from '../stores/connection'
import { useSession } from '../stores/session'

interface ServerRequest {
  method?: string
  body?: string
  signal?: AbortSignal
  credentials?: RequestCredentials
}

interface ServerConfig {
  googleClientId: string
  mediaReader: string
  viewOnce?: boolean
}

export interface SignIn {
  provider: string
  credential: string
  nonce: string
  handle?: string
  acceptedTerms?: boolean
  language?: Language
}

export type SecondStepAnswer =
  | { method: Exclude<SecondStepMethod, 'passkey'>; code: string }
  | { method: 'passkey'; passkey: PasskeyAnswer }

const serverUrl = () => useConnection.getState().serverUrl
const apiUrl = (path: string) => new URL(`${serverUrl()}/api/${path}`, location.origin)
// Lax cookies do not travel between sites, so a separate API needs a bearer token.
const usesBearer = () => apiUrl('').origin !== location.origin
const renewAfter = 24 * 3_600_000

const domainCodes: Record<number, DomainErrorCode> = {
  400: 'invalid',
  401: 'unauthenticated',
  403: 'forbidden',
  404: 'not-found',
  409: 'conflict',
  429: 'quota',
}

class ClockError extends RequestError {
  constructor(
    message: string,
    readonly serverTime: number,
  ) {
    super(403, message)
  }
}

let clockOffset = 0

// Credentials of one server must never reach another.
async function readCredentials() {
  const credentials = await sessionCredentials.read()
  return credentials && (credentials.server ?? '') !== serverUrl() ? null : credentials
}

const saveCredentials = (user: User, issued: IssuedCredentials) =>
  sessionCredentials.save(user, { ...issued, server: serverUrl() })

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(apiUrl(path), init).catch((error) => {
    if (init.signal?.aborted) throw error
    throw new RequestError(0, '無法連線，請檢查網路後重試')
  })
  if (response.ok) return response

  const { status } = response
  const {
    message = '系統發生錯誤，請稍後再試',
    reason,
    serverTime,
    secondStep,
  }: { message?: string; reason?: string; serverTime?: number; secondStep?: SecondStepRequest } = await response.json().catch(() => ({}))
  if (serverTime) throw new ClockError(message, serverTime)
  if (secondStep) throw new SecondStepError(message, secondStep)
  const code = domainCodes[status]
  throw code ? new DomainError(code, message, reason) : new RequestError(status, message)
}

const jsonHeaders = { 'Content-Type': 'application/json' }

async function signatureHeaders({ signingKey, token }: Credentials, path: string, method: string, body: string) {
  const date = new Date(Date.now() + clockOffset).toISOString()
  const nonce = crypto.randomUUID()
  const { pathname, search } = apiUrl(path)
  const signed = {
    method,
    path: pathname + search,
    date,
    nonce,
    body: new TextEncoder().encode(body),
  }
  const signature = await (signingKey ? signRequest(signingKey, signed) : deviceSession.sign(signed))
  return {
    'X-Date': date,
    'X-Nonce': nonce,
    'X-Signature': signature,
    ...(token && { Authorization: `Bearer ${token}` }),
  }
}

async function requestAs(credentials: Credentials | null | undefined, path: string, input: ServerRequest): Promise<Response> {
  const { method = 'POST', body = '', signal, credentials: cookies } = input
  const attempt = async () =>
    request(path, {
      method,
      signal,
      credentials: cookies,
      ...(method === 'POST' && { body }),
      headers: {
        ...(method === 'POST' && jsonHeaders),
        ...(credentials && (await signatureHeaders(credentials, path, method, body))),
      },
    })
  try {
    return await attempt()
  } catch (error) {
    if (!(error instanceof ClockError)) throw error
    clockOffset = error.serverTime - Date.now()
    return attempt()
  }
}

const endSession = (token?: string) =>
  usesBearer() && !token
    ? null
    : request('session', { method: 'DELETE', headers: token ? { Authorization: `Bearer ${token}` } : {} })

async function expireSession({ issuedAt }: Credentials) {
  useSession.getState().close(true)
  if ((await readCredentials())?.issuedAt !== issuedAt) return
  await sessionCredentials.clear()
  await endSession()
}

export async function fetchServer(path: string, input: ServerRequest = {}): Promise<Response> {
  const { status, user, close } = useSession.getState()
  const credentials = status === 'signed-out' ? null : await readCredentials()
  if (user && credentials?.userId !== user.id) {
    close(true)
    throw new DomainError('unauthenticated', '登入狀態已變更，請重新登入')
  }

  try {
    return await requestAs(credentials, path, input)
  } catch (error) {
    // A wrong code or passkey has a reason, and the session is still good.
    if (!isDomainError(error, 'unauthenticated') || error.reason) throw error
    if (credentials) {
      await expireSession(credentials).catch(() => undefined)
      throw error
    }
    // The cookie may outlive its signing key, or another tab may have signed in.
    const fromOtherTab = await readCredentials()
    // The key could not be read, so the cookie may still be good and only this request goes without it.
    if (fromOtherTab === undefined) return requestAs(null, path, { ...input, credentials: 'omit' })
    if (!fromOtherTab) {
      if (usesBearer()) throw error
      await endSession()
    }
    return requestAs(fromOtherTab, path, input)
  }
}

export const callServer = async <T>(path: string, input: unknown, signal?: AbortSignal): Promise<T> =>
  (await fetchServer(path, { body: JSON.stringify(input), signal })).json()

export const serverGateway = createGateway((group, method, args) => callServer(`${group}/${method}`, args))

export const fetchConfig = async (): Promise<ServerConfig> => (await request('config')).json()

export async function fetchRealtimeAddress(): Promise<string | null> {
  const { ticket } = await callServer<{ ticket: string | null }>('realtime', {})
  if (!ticket) return null
  const address = apiUrl(`realtime?${new URLSearchParams({ ticket })}`)
  address.protocol = address.protocol.replace('http', 'ws')
  return address.href
}

export const checkServer = async () => void (await request('health'))

// Google signs the bound value, so a token given to one server is worthless at another.
export async function fetchSignInNonce() {
  const { nonce }: { nonce: string } = await (await request('session/nonce')).json()
  return { nonce, bound: await bindNonce(apiUrl('').origin, nonce) }
}

const post = (path: string, input: object, init: RequestInit = {}) =>
  request(path, { ...init, method: 'POST', headers: jsonHeaders, body: JSON.stringify(input) })

async function openServerSession(path: string, input: object): Promise<User> {
  const response = await post(path, { ...input, bearer: usesBearer() })
  const { user, ...credentials }: { user: User } & IssuedCredentials = await response.json()
  await saveCredentials(user, credentials)
  return user
}

export const startServerSession = (signIn: SignIn) => openServerSession('session', signIn)

export const finishSecondStep = (ticket: string, answer: SecondStepAnswer) =>
  openServerSession('session/second', { ticket, ...answer })

export const startPasskeySession = (passkey: PasskeyAnswer) => openServerSession('session/passkey', { passkey })

export async function fetchPasskeyRequest(ticket?: string): Promise<PasskeyRequest> {
  const response = await post('passkeys/challenge', { ticket }, { credentials: 'omit' })
  return (await response.json()).options
}

export async function restoreServerSession() {
  const credentials = await readCredentials()
  const { open, close } = useSession.getState()
  if (!credentials) return close()
  const user = await serverGateway.users.profile().catch((error) => {
    if (isDomainError(error, 'unauthenticated')) return null
    throw error
  })
  if (!user) return useSession.getState().expired ? undefined : close(true)
  if (Date.now() - credentials.issuedAt > renewAfter) {
    await callServer<IssuedCredentials>('session/renew', [])
      .then((renewed) => saveCredentials(user, renewed))
      .catch(() => undefined)
  }
  if (useSession.getState().status === 'restoring') open(user)
}

export async function endServerSession() {
  const credentials = await readCredentials()
  await sessionCredentials.clear()
  await endSession(credentials?.token)
}

export const endAllSessions = () => callServer<null>('session/end-all', [])
