import {
  comicCall,
  createLocalGateway,
  createSecurity,
  createUsecases,
  DomainError,
  isGcpProject,
  MAX_TEXT_LENGTH,
  polishPrompt,
  readOperation,
  readText,
  readTitles,
  textCall,
  titlePrompt,
  videoCall,
  videoCheckCall,
  VIDEO_EXPIRED,
  type DomainErrorCode,
  type Dependencies,
  type Embed,
  type Gateway,
  type Counters,
  type Store,
  type TextPrompt,
  type User,
} from '@dreamer/core'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { cors } from 'hono/cors'
import { secureHeaders } from 'hono/secure-headers'
import type { ContentfulStatusCode } from 'hono/utils/http-status'
import { z } from 'zod'
import { createSessions, createSignInNonces, createTickets, sessionLifetime, type Session, type VerifyIdentity } from './auth'
import { ApiError } from './errors'
import { createLimits, isWrite, type CheckRate } from './limits'
import { createMediaClient, mediaIdPattern, MissingMediaError, rangeHeaders } from './media'
import { createPasskeys } from './passkeys'
import { findProcedure, handle, language } from './procedures'
import type { Realtime } from './realtime'
import { checkSignature, type SignatureResult } from './request-signature'
import { createSecondStep } from './second-step'
import { addSecurityRoutes, type Credential } from './security-routes'
import type { ServiceAccount } from './service-account'
import { createVertexClient } from './vertex'

export interface AppOptions {
  store: Store
  counters: Counters
  checkRate: CheckRate
  addressOf: (c: Context) => string
  verifiers: Record<string, VerifyIdentity>
  serviceAccount: ServiceAccount
  gcpProject: string
  fetch: typeof fetch
  now: () => Date
  sessionSecret: string
  googleClientId: string
  secureCookies: boolean
  // Without it people ask for news from time to time.
  realtime?: Realtime
  // Without it dreams are compared by their omens alone.
  embed?: Embed
  // The addresses under which people reach this server, never read from a request.
  publicOrigins: string[]
  allowedOrigins: string[]
  // SHA-256 of the certificates that sign the Android app, in hex.
  androidCertificates: string[]
}

const statuses: Record<DomainErrorCode, ContentfulStatusCode> = {
  invalid: 400,
  unauthenticated: 401,
  forbidden: 403,
  'not-found': 404,
  conflict: 409,
  quota: 429,
}

const rejections: Record<Exclude<SignatureResult, 'valid'>, { status: ContentfulStatusCode; message: string }> = {
  invalid: { status: 401, message: '請求簽章無效，請重新登入' },
  stale: { status: 403, message: '裝置時間不正確，請校正後重試' },
  replayed: { status: 409, message: '此請求已處理過' },
}

const credentialSchema = z.object({
  provider: z.string().max(50),
  credential: z.string().min(1).max(8192),
  nonce: z.string().max(200),
  handle: handle.optional(),
  acceptedTerms: z.boolean().optional(),
  language: language.optional(),
  bearer: z.boolean().optional(),
})
const text = z.string().trim().min(1).max(MAX_TEXT_LENGTH)
const titlesSchema = z.object({ description: text })
const polishSchema = z.object({ text })

const emptyAnswer = () => new ApiError(502, 'AI 沒有回傳內容，請再試一次')

const parseJson = (body: Uint8Array): unknown => {
  try {
    return JSON.parse(new TextDecoder().decode(body))
  } catch {
    return null
  }
}

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input)
  if (!result.success) throw new ApiError(400, '輸入資料格式不正確')
  return result.data
}

export function createApp({
  store,
  counters,
  checkRate,
  addressOf,
  verifiers,
  serviceAccount,
  gcpProject,
  fetch,
  now,
  sessionSecret,
  googleClientId,
  secureCookies,
  realtime,
  embed,
  publicOrigins,
  allowedOrigins,
  androidCertificates,
}: AppOptions) {
  if (!isGcpProject(gcpProject)) throw new Error('GCP_PROJECT_ID is invalid')

  const sessions = createSessions(sessionSecret, counters, now)
  const signInNonces = createSignInNonces(sessionSecret, publicOrigins, counters, now)
  const tickets = createTickets(sessionSecret, counters, sessions.isActive, now)
  const security = createSecurity({ store, counters, now })
  const passkeys = createPasskeys({
    secret: sessionSecret,
    counters,
    security,
    now,
    publicOrigins,
    allowedOrigins,
    androidCertificates,
  })
  const { generationOf } = sessions
  const secondStep = createSecondStep({ secret: sessionSecret, counters, security, passkeys, generationOf, now })
  const { requireRate, requireDailyWrite } = createLimits(counters, checkRate, now)
  const callVertex = createVertexClient(serviceAccount, fetch)
  const media = createMediaClient(serviceAccount, fetch)
  const dependencies: Dependencies = {
    store,
    counters,
    createId: () => crypto.randomUUID(),
    now,
    hasFile: (driveUrl) => media.exists(driveUrl.replace('drive://', '')),
    isOwnAvatar: (userId, driveUrl) => media.isAvatarOf(driveUrl.replace('drive://', ''), userId),
    findAttachment: (userId, driveUrl) => media.findAttachment(driveUrl.replace('drive://', ''), userId),
  }
  const usecases = createUsecases(dependencies)

  const runLater = (c: Context, work: Promise<unknown>) => c.executionCtx.waitUntil(work.catch(console.error))

  // Signals and comparisons must outlive the answer, so they belong to one request.
  const usecasesFor = (c: Context) =>
    realtime
      ? createUsecases({
          ...dependencies,
          embed,
          runLater: (work) => runLater(c, work),
          notify: (userId, signal) => runLater(c, realtime.signal(userId, signal)),
        })
      : usecases
  const cookieName = secureCookies ? '__Host-session' : 'session'
  const cookie = { path: '/', httpOnly: true, sameSite: 'Lax', secure: secureCookies } as const

  const bearerToken = (c: Context) => c.req.header('Authorization')?.replace(/^Bearer /, '')
  const sessionToken = (c: Context) => bearerToken(c) ?? getCookie(c, cookieName)

  async function authenticate(c: Context): Promise<{ session: Session | null; input: unknown }> {
    const token = sessionToken(c)
    const session = token === undefined ? null : await sessions.read(token)
    await (session ? requireRate('user', session.userId) : requireRate('address', addressOf(c)))
    const body = new Uint8Array(await c.req.arrayBuffer())
    if (token === undefined) return { session: null, input: parseJson(body) }

    if (!session || !(await sessions.isActive(session))) throw new ApiError(401, '登入已失效，請重新登入')
    const signature = await checkSignature(c.req.raw, body, session, counters, now)
    if (signature === 'valid') return { session, input: parseJson(body) }
    const { status, message } = rejections[signature]
    throw new ApiError(status, message, signature === 'stale' ? { serverTime: now().getTime() } : {})
  }

  async function requireSession(c: Context): Promise<{ session: Session; user: User; input: unknown }> {
    const { session, input } = await authenticate(c)
    const user = session && (await store.users.get(session.userId))
    if (!user) throw new DomainError('unauthenticated', '請先登入')
    return { session, user, input }
  }

  async function startSession(c: Context, userId: string, bearer = false, known?: Partial<Session>) {
    const { token, signingKey } = await sessions.issue(userId, known)
    if (bearer) return { signingKey, token }
    setCookie(c, cookieName, token, { ...cookie, maxAge: sessionLifetime })
    return { signingKey }
  }

  const wrongSignIn = (message: string) => new ApiError(401, message, { reason: 'wrong_google' })

  async function identify({ provider, credential, nonce }: Credential) {
    if (!Object.hasOwn(verifiers, provider)) throw new ApiError(400, '不支援此登入方式')
    const nonces = await signInNonces.expect(nonce)
    if (!nonces) throw wrongSignIn('登入已逾時，請再按一次登入')
    const identity = await verifiers[provider](credential, nonces).catch(() => null)
    if (!identity || !(await signInNonces.use(nonce))) throw wrongSignIn('登入驗證失敗，請再試一次')
    return identity
  }

  async function requireOwn(userId: string, credential: Credential) {
    const { subject } = await identify(credential)
    const where = { user_id: userId, provider: credential.provider, subject }
    if (!(await store.identities.count({ where }))) throw wrongSignIn('請選擇這個帳號所用的 Google 帳號')
  }

  async function welcome(c: Context, userId: string, bearer?: boolean) {
    const user = await store.users.get(userId)
    if (!user) throw new ApiError(401, '找不到這個帳號', { reason: 'ticket_expired' })
    return c.json({ user, ...(await startSession(c, userId, bearer)) })
  }

  async function answerText<T extends string | string[]>(
    user: User,
    prompt: TextPrompt,
    read: (answer: unknown) => T,
  ): Promise<T> {
    await requireRate('ai', user.id)
    await usecases.rateLimits.takeText(user.id)
    const { text } = await usecases.models.list(user.id)
    const answer = read(await (await callVertex(textCall(gcpProject, text, prompt), user)).json())
    if (!answer.length) throw emptyAnswer()
    return answer
  }

  const streamJson = (c: Context, response: Response) =>
    c.body(response.body as ReadableStream, 200, { 'Content-Type': 'application/json' })

  const endOthers = async (c: Context, userId: string, kept?: Session) => {
    await sessions.endAll(userId, kept)
    if (realtime) runLater(c, realtime.close(userId))
  }

  const endSessions = async (c: Context, userId: string) => {
    await endOthers(c, userId)
    deleteCookie(c, cookieName, cookie)
  }

  const app = new Hono().basePath('/api')

  // Comes before the headers below, which an accepted WebSocket cannot take.
  app.get('/realtime', async (c) => {
    await requireRate('address', addressOf(c))
    if (!realtime) return c.notFound()
    if (c.req.header('Upgrade')?.toLowerCase() !== 'websocket') throw new ApiError(426, '僅接受 WebSocket')
    if (![...publicOrigins, ...allowedOrigins].includes(c.req.header('Origin') ?? '')) {
      throw new ApiError(403, '不接受這個來源的連線')
    }
    const userId = await tickets.use(c.req.query('ticket') ?? '')
    if (!userId) throw new ApiError(401, '連線已逾時，請再試一次')
    return realtime.connect(userId, c.req.raw)
  })

  app.use(
    secureHeaders({
      contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
      strictTransportSecurity: 'max-age=31536000',
      xFrameOptions: 'DENY',
    }),
  )
  app.use(
    cors({
      origin: allowedOrigins,
      allowHeaders: ['Content-Type', 'Authorization', 'Range', 'X-Date', 'X-Nonce', 'X-Signature'],
      exposeHeaders: rangeHeaders,
      maxAge: 86_400,
    }),
  )
  app.use(bodyLimit({ maxSize: 256 * 1024, onError: (c) => c.json({ message: '內容過大' }, 413) }))
  app.use(async (c, next) => {
    c.header('Cache-Control', 'no-store')
    if (c.req.method === 'POST' && !c.req.header('Content-Type')?.startsWith('application/json')) {
      throw new ApiError(415, '僅接受 JSON')
    }
    await next()
  })

  app.notFound((c) => c.json({ message: '找不到此功能' }, 404))
  app.onError((error, c) => {
    if (error instanceof DomainError) {
      return c.json({ message: error.message, reason: error.reason }, statuses[error.code])
    }
    if (error instanceof ApiError) return c.json({ message: error.message, ...error.details }, error.status)
    console.error(error)
    return c.json({ message: '系統發生錯誤，請稍後再試' }, 500)
  })

  app.get('/health', (c) => c.json({ ok: true }))
  app.get('/config', (c) => c.json({ googleClientId, mediaReader: serviceAccount.email, viewOnce: true }))

  app.get('/session/nonce', async (c) => {
    await requireRate('address', addressOf(c))
    return c.json({ nonce: await signInNonces.issue() })
  })

  app.post('/session', async (c) => {
    await requireRate('session', addressOf(c))
    const { provider, credential, nonce, bearer, ...options } = parse(credentialSchema, await c.req.json().catch(() => null))
    const identity = await identify({ provider, credential, nonce })
    const user = await usecases.users.signIn({ ...identity, ...options, provider }).catch(async (error) => {
      await signInNonces.giveBack(nonce)
      throw error
    })
    // Read first, so switching two steps on meanwhile ends this session too.
    const generation = await sessions.generationOf(user.id)
    const asked = await secondStep.ask(user.id)
    if (asked) {
      const message = '這個帳號開啟了兩步驟驗證，請更新到最新版本再登入'
      throw new ApiError(409, message, { reason: 'needs_second_step', secondStep: asked })
    }
    return c.json({ user, ...(await startSession(c, user.id, bearer, { generation })) })
  })

  addSecurityRoutes(app, {
    security,
    passkeys,
    secondStep,
    requireRate,
    addressOf,
    requireSession,
    welcome,
    requireOwn,
    endOthers,
    parse,
  })

  app.post('/session/renew', async (c) => {
    const { session } = await requireSession(c)
    return c.json(await startSession(c, session.userId, bearerToken(c) !== undefined, session))
  })

  app.post('/session/end-all', async (c) => {
    const { session } = await requireSession(c)
    await endSessions(c, session.userId)
    return c.json(null)
  })

  app.post('/realtime', async (c) => {
    const { session } = await requireSession(c)
    return c.json({ ticket: realtime ? await tickets.issue(session) : null })
  })

  // Works without a signature, so a wrong clock or a lost key cannot keep anyone signed in.
  app.delete('/session', async (c) => {
    await requireRate('address', addressOf(c))
    const session = await sessions.read(sessionToken(c) ?? '')
    if (session) await sessions.end(session)
    deleteCookie(c, cookieName, cookie)
    return c.body(null, 204)
  })

  app.get('/media/:id', async (c) => {
    const id = c.req.param('id')
    if (!mediaIdPattern.test(id)) throw new ApiError(400, '媒體代碼不正確')
    const { session } = await authenticate(c)
    const driveUrl = `drive://${id}`
    const viewer = session?.userId ?? null
    const isArtwork = await usecases.artworks.canView(viewer, driveUrl)
    const access = isArtwork ? 'always' : await usecases.messages.accessTo(viewer, driveUrl)
    if (!access) throw new MissingMediaError()
    const reading = c.req.query('size') === 'thumb' ? media.readThumbnail(id) : media.read(id, c.req.header('Range'))
    const { body, status, headers } = await reading.catch(async (error) => {
      if (isArtwork && error instanceof MissingMediaError) await usecases.artworks.markLost(driveUrl)
      throw error
    })
    for (const [name, value] of Object.entries(headers)) c.header(name, value)
    if (access === 'once') c.header('Cache-Control', 'no-store')
    return c.body(body, status)
  })

  app.post('/ai/titles', async (c) => {
    const { user, input } = await requireSession(c)
    const { description } = parse(titlesSchema, input)
    return c.json({ titles: await answerText(user, titlePrompt(description), readTitles) })
  })

  app.post('/ai/polish', async (c) => {
    const { user, input } = await requireSession(c)
    const polish = parse(polishSchema, input)
    return c.json({ text: await answerText(user, polishPrompt(polish.text), readText) })
  })

  app.post('/ai/artworks/:id', async (c) => {
    const { user } = await requireSession(c)
    await requireRate('ai', user.id)
    const id = c.req.param('id')
    const { artwork, prompt, release } = await usecases.artworks.claim(user.id, id)
    const isComic = artwork.kind === 'comic'
    const call = (isComic ? comicCall : videoCall)(gcpProject, artwork, prompt)
    const response = await callVertex(call, user).catch(async (error) => {
      await release()
      throw error
    })
    if (isComic) return streamJson(c, response)
    const operation = readOperation(await response.json())
    if (!operation) {
      await usecases.artworks.fail(user.id, id)
      throw emptyAnswer()
    }
    await usecases.artworks.setSystemOperation(user.id, id, operation)
    return c.json({ started: true })
  })

  app.post('/ai/artworks/:id/check', async (c) => {
    const { user } = await requireSession(c)
    const { model, operation } = await usecases.artworks.getOperation(user.id, c.req.param('id'))
    const expired = new ApiError(410, VIDEO_EXPIRED)
    return streamJson(c, await callVertex(videoCheckCall(gcpProject, model, operation), user, expired))
  })

  app.post('/:group/:method', async (c) => {
    const { session, input } = await authenticate(c)
    const { group, method } = c.req.param()
    const schema = findProcedure(group, method)
    if (!schema) return c.notFound()
    const gateway = createLocalGateway(usecasesFor(c), session?.userId ?? null)
    const methods = gateway[group as keyof Gateway] as unknown as Record<
      string,
      (...args: unknown[]) => Promise<unknown>
    >
    const args = parse(schema, input)
    if (session && isWrite(method)) {
      await requireRate('write', session.userId)
      await requireDailyWrite(session.userId, `${group}/${method}`)
    }
    const isDeletion = group === 'users' && method === 'deleteAccount'
    if (session && isDeletion && (await security.isOn(session.userId))) {
      await secondStep.requireConfirmation(session, String(args[1] ?? ''))
    }
    const result = await methods[method](...args)
    if (session && isDeletion) {
      await endSessions(c, session.userId)
      await security.forget(session.userId)
    }
    return c.json(result ?? null)
  })

  return app
}
