import { importSigningKey, signRequest } from '@dreamer/core/signing'
import { createMemoryCounters, createMemoryStore } from '@dreamer/storage/memory'
import { save, type Artwork, type ArtworkView, type DreamView, type User } from '@dreamer/core'
import { createApp, type AppOptions } from '../src/app'

export interface Session {
  cookie?: string
  token?: string
  signingKey: string
}

interface SignOverrides {
  method?: string
  date?: string
  nonce?: string
}

export async function sign(
  path: string,
  body: string,
  { cookie = '', token, signingKey }: Session,
  { method = 'POST', date = new Date().toISOString(), nonce = crypto.randomUUID() }: SignOverrides = {},
): Promise<Record<string, string>> {
  const signature = await signRequest(await importSigningKey(signingKey), {
    method,
    path: `/api/${path}`,
    date,
    nonce,
    body: new TextEncoder().encode(body),
  })
  return {
    'Content-Type': 'application/json',
    'X-Date': date,
    'X-Nonce': nonce,
    'X-Signature': signature,
    ...(token ? { Authorization: `Bearer ${token}` } : { cookie }),
  }
}

export interface FetchCall {
  url: string
  method?: string
  headers: Headers
  redirect?: RequestRedirect
  body: any
}

export function createHarness(overrides: Partial<AppOptions> = {}) {
  const calls: FetchCall[] = []
  const upstream: { respond: (call: FetchCall) => Response | Promise<Response> } = {
    respond: ({ url }) => {
      throw new Error(`Unexpected request to ${url}`)
    },
  }
  const store = overrides.store ?? createMemoryStore()
  const app = createApp({
    store,
    counters: createMemoryCounters(),
    checkRate: async () => true,
    addressOf: () => '203.0.113.1',
    verifiers: {
      google: async (credential) => {
        if (credential === 'bad') throw new Error('invalid')
        return { subject: `google-${credential}`, email: `${credential}@example.com`, name: credential, photoUrl: null }
      },
    },
    serviceAccount: { email: 'reader@example.iam.gserviceaccount.com', getAccessToken: async () => 'service-token' },
    gcpProject: 'dreamer-test',
    fetch: async (input, init) => {
      const call = {
        url: String(input),
        method: init?.method,
        headers: new Headers(init?.headers),
        redirect: init?.redirect,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      }
      calls.push(call)
      return upstream.respond(call)
    },
    now: () => new Date(),
    sessionSecret: 'x'.repeat(32),
    googleClientId: 'client',
    secureCookies: true,
    publicOrigins: ['https://dreamer.example'],
    allowedOrigins: ['https://pages.example', 'https://localhost', 'capacitor://localhost'],
    androidCertificates: ['ab'.repeat(32)],
    ...overrides,
  })

  const context = { waitUntil() {}, passThroughOnException() {}, props: {} }
  const send = async (path: string, body: string, headers: Record<string, string>) =>
    app.request(`/api/${path}`, { method: 'POST', headers, body }, {}, context)

  const post = async (path: string, value: unknown, session?: Session) => {
    const body = JSON.stringify(value)
    return send(path, body, session ? await sign(path, body, session) : { 'Content-Type': 'application/json' })
  }

  const get = async (path: string, session?: Session, headers: Record<string, string> = {}) =>
    app.request(`/api/${path}`, {
      headers: { ...(session && (await sign(path, '', session, { method: 'GET' }))), ...headers },
    })

  const enter = async (fields: object) => {
    const { nonce } = (await (await get('session/nonce')).json()) as { nonce: string }
    return post('session', { provider: 'google', nonce, ...fields })
  }

  const signIn = async (name: string) => {
    const response = await enter({ credential: name, handle: name, acceptedTerms: true })
    const { user, signingKey } = (await response.json()) as { user: User; signingKey: string }
    return { cookie: response.headers.get('set-cookie')!.split(';')[0], signingKey, user, response }
  }

  const call = async <T>(path: string, args: unknown[], session: Session): Promise<T> => {
    const response = await post(path, args, session)
    if (!response.ok) throw new Error(`${path} responded with ${response.status}: ${await response.text()}`)
    return (await response.json()) as T
  }

  const createDream = (session: Session, visibility: DreamView['visibility'] = 'public', date = '2026-12-01') =>
    call<DreamView>('dreams/create', [{ date, description: '海底的月亮', visibility }], session)

  const begin = (session: Session, dreamId: string, kind: Artwork['kind'] = 'comic', mode: Artwork['mode'] = 'system') =>
    call<ArtworkView>('artworks/begin', [{ dreamId, kind, mode, withCharacter: false }], session)

  const saveArtwork = (artwork: Artwork) => store.commit([save('artworks', artwork)])

  const promote = ({ user }: { user: User }) => store.commit([save('users', { ...user, role: 'admin' })])

  return { app, store, promote, calls, upstream, send, post, get, enter, signIn, call, createDream, begin, saveArtwork }
}

export function openStream(firstChunk: string) {
  let controller!: ReadableStreamDefaultController<Uint8Array>
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    start(streamController) {
      controller = streamController
      controller.enqueue(encoder.encode(firstChunk))
    },
  })
  return {
    body,
    finish(lastChunk: string) {
      controller.enqueue(encoder.encode(lastChunk))
      controller.close()
    },
  }
}

export async function readInTwoSteps(response: Response, finish: () => void) {
  const reader = response.body!.getReader()
  const decoder = new TextDecoder()
  const first = decoder.decode((await reader.read()).value)
  finish()
  let rest = ''
  for (let part = await reader.read(); !part.done; part = await reader.read()) rest += decoder.decode(part.value)
  return { first, rest }
}
