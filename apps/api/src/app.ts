import {
  comicCall,
  createLocalGateway,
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
  type DomainErrorCode,
  type Gateway,
  type NonceGuard,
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
import { createSessions, sessionLifetime, type Session, type VerifyIdentity } from './auth'
import { ApiError } from './errors'
import { createMediaClient, mediaIdPattern, rangeHeaders } from './media'
import { findProcedure, handle, language } from './procedures'
import { checkSignature, type SignatureResult } from './request-signature'
import type { ServiceAccount } from './service-account'
import { createTextQuota } from './text-quota'
import { createVertexClient } from './vertex'

export interface AppOptions {
  store: Store
  claimNonce: NonceGuard
  verifiers: Record<string, VerifyIdentity>
  serviceAccount: ServiceAccount
  gcpProject: string
  fetch: typeof fetch
  now: () => Date
  sessionSecret: string
  googleClientId: string
  secureCookies: boolean
  allowedOrigins: string[]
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

const artworkClaimLifetime = 60 * 60_000

const credentialSchema = z.object({
  provider: z.string().max(50),
  credential: z.string().min(1).max(8192),
  nonce: z.string().max(200).optional(),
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
  claimNonce,
  verifiers,
  serviceAccount,
  gcpProject,
  fetch,
  now,
  sessionSecret,
  googleClientId,
  secureCookies,
  allowedOrigins,
}: AppOptions) {
  if (!isGcpProject(gcpProject)) throw new Error('GCP_PROJECT_ID is invalid')

  const usecases = createUsecases({ store, createId: () => crypto.randomUUID(), now })
  const sessions = createSessions(sessionSecret, now)
  const callVertex = createVertexClient(serviceAccount, fetch)
  const media = createMediaClient(serviceAccount, fetch)
  const claimText = createTextQuota(claimNonce, now)
  const cookieName = secureCookies ? '__Host-session' : 'session'
  const cookie = { path: '/', httpOnly: true, sameSite: 'Lax', secure: secureCookies } as const

  const bearerToken = (c: Context) => c.req.header('Authorization')?.replace(/^Bearer /, '')

  async function authenticate(c: Context): Promise<{ session: Session | null; input: unknown }> {
    const token = bearerToken(c) ?? getCookie(c, cookieName)
    const body = new Uint8Array(await c.req.arrayBuffer())
    if (token === undefined) return { session: null, input: parseJson(body) }

    const session = await sessions.read(token)
    if (!session) throw new ApiError(401, '登入已失效，請重新登入')
    const signature = await checkSignature(c.req.raw, body, session, claimNonce, now)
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

  async function startSession(c: Context, userId: string, bearer = false, sessionId?: string) {
    const { token, signingKey } = await sessions.issue(userId, sessionId)
    if (bearer) return { signingKey, token }
    setCookie(c, cookieName, token, { ...cookie, maxAge: sessionLifetime })
    return { signingKey }
  }

  async function answerText<T extends string | string[]>(
    user: User,
    prompt: TextPrompt,
    read: (answer: unknown) => T,
  ): Promise<T> {
    await claimText(user.id)
    const { text } = await usecases.models.list(user.id)
    const answer = read(await (await callVertex(textCall(gcpProject, text, prompt), user)).json())
    if (!answer.length) throw emptyAnswer()
    return answer
  }

  const streamJson = (c: Context, response: Response) =>
    c.body(response.body as ReadableStream, 200, { 'Content-Type': 'application/json' })

  const app = new Hono().basePath('/api')

  app.use(secureHeaders())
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
  app.get('/config', (c) => c.json({ googleClientId, mediaReader: serviceAccount.email }))

  app.post('/session', async (c) => {
    const { provider, credential, nonce, bearer, ...options } = parse(credentialSchema, await c.req.json().catch(() => null))
    if (!Object.hasOwn(verifiers, provider)) throw new ApiError(400, '不支援此登入方式')
    const identity = await verifiers[provider](credential, nonce).catch(() => null)
    if (!identity) throw new ApiError(401, '登入驗證失敗')
    const user = await usecases.users.signIn({ ...identity, ...options, provider })
    return c.json({ user, ...(await startSession(c, user.id, bearer)) })
  })

  app.post('/session/renew', async (c) => {
    const { session } = await requireSession(c)
    return c.json(await startSession(c, session.userId, bearerToken(c) !== undefined, session.id))
  })

  app.delete('/session', (c) => {
    deleteCookie(c, cookieName, cookie)
    return c.body(null, 204)
  })

  app.get('/media/:id', async (c) => {
    const id = c.req.param('id')
    if (!mediaIdPattern.test(id)) throw new ApiError(400, '媒體代碼不正確')
    const { session } = await authenticate(c)
    if (!(await usecases.artworks.canView(session?.userId ?? null, `drive://${id}`))) {
      throw new ApiError(404, '找不到媒體')
    }
    const { body, status, headers } = await (c.req.query('size') === 'thumb'
      ? media.readThumbnail(id)
      : media.read(id, c.req.header('Range')))
    for (const [name, value] of Object.entries(headers)) c.header(name, value)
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
    const id = c.req.param('id')
    const { artwork, prompt } = await usecases.artworks.claim(user.id, id)
    // The store cannot compare and set, so the nonce picks one of two simultaneous claims.
    if (!(await claimNonce(`artwork:${id}`, now().getTime() + artworkClaimLifetime))) {
      throw new DomainError('conflict', '此作品已開始生成')
    }
    const isComic = artwork.kind === 'comic'
    const call = (isComic ? comicCall : videoCall)(gcpProject, artwork, prompt)
    const response = await callVertex(call, user).catch(async (error) => {
      await usecases.artworks.release(user.id, id)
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
    return streamJson(c, await callVertex(videoCheckCall(gcpProject, model, operation), user))
  })

  app.post('/:group/:method', async (c) => {
    const { session, input } = await authenticate(c)
    const { group, method } = c.req.param()
    const schema = findProcedure(group, method)
    if (!schema) return c.notFound()
    const gateway = createLocalGateway(usecases, session?.userId ?? null)
    const methods = gateway[group as keyof Gateway] as unknown as Record<
      string,
      (...args: unknown[]) => Promise<unknown>
    >
    const result = await methods[method](...parse(schema, input))
    if (group === 'users' && method === 'deleteAccount') deleteCookie(c, cookieName, cookie)
    return c.json(result ?? null)
  })

  return app
}
