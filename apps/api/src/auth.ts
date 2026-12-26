import type { Counters, VerifiedIdentity } from '@dreamer/core'
import { bindNonce, importSigningKey, signText } from '@dreamer/core/signing'
import { createRemoteJWKSet, jwtVerify, SignJWT, type JWTPayload } from 'jose'

export type VerifyIdentity = (credential: string, nonces: string[]) => Promise<VerifiedIdentity>

export interface Session {
  id: string
  userId: string
  signingKey: CryptoKey
  generation: number
}

export const sessionLifetime = 60 * 60 * 24 * 30
const nonceLifetime = 30 * 60_000

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))

export const createGoogleVerifier =
  (clientIds: string[], keys: Parameters<typeof jwtVerify>[1] = googleKeys): VerifyIdentity =>
  async (credential, nonces) => {
    const { payload } = await jwtVerify(credential, keys, {
      algorithms: ['RS256'],
      audience: clientIds,
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      requiredClaims: ['exp', 'sub'],
    })
    if (!nonces.includes(String(payload.nonce))) throw new Error('Nonce does not match')
    return {
      subject: String(payload.sub),
      email: payload.email_verified === true && typeof payload.email === 'string' ? payload.email : null,
      name: String(payload.name ?? ''),
      photoUrl: typeof payload.picture === 'string' ? payload.picture : null,
    }
  }

export function createSignInNonces(secret: string, origins: string[], counters: Counters, now: () => Date) {
  const root = importSigningKey(secret)
  const seal = async (content: string) => `${content}.${await signText(await root, `sign-in:${content}`)}`

  return {
    issue: () => seal(`${now().getTime() + nonceLifetime}.${crypto.randomUUID()}`),

    // Resolves to the values an ID token may carry, or to null for a nonce that is forged or too old.
    async expect(nonce: string): Promise<string[] | null> {
      const content = nonce.slice(0, nonce.lastIndexOf('.'))
      if (nonce !== (await seal(content)) || parseInt(content) < now().getTime()) return null
      return Promise.all(origins.map((origin) => bindNonce(origin, nonce)))
    },

    use: (nonce: string) => counters.take({ id: `sign-in:${nonce}`, limit: 1, expiresAt: parseInt(nonce) }),
    giveBack: (nonce: string) => counters.giveBack(`sign-in:${nonce}`),
  }
}

type TokenClaims = JWTPayload & Required<Pick<JWTPayload, 'jti' | 'sub' | 'exp'>>

// Every audience is a kind of token of its own, useless as any other kind.
export function createTokens(secret: string, audience: string, lifetime: number, now: () => Date) {
  const key = new TextEncoder().encode(secret)
  const issuer = 'dreamer'

  return {
    issue: (userId: string, claims: JWTPayload = {}): Promise<string> =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: 'HS256' })
        .setJti(crypto.randomUUID())
        .setSubject(userId)
        .setIssuer(issuer)
        .setAudience(audience)
        .setExpirationTime(Math.floor((now().getTime() + lifetime) / 1000))
        .sign(key),

    async read(token: string): Promise<TokenClaims | null> {
      const options = { issuer, audience, algorithms: ['HS256'], requiredClaims: ['jti', 'sub', 'exp'], currentDate: now() }
      const verified = await jwtVerify(token, key, options).catch(() => null)
      return (verified?.payload as TokenClaims) ?? null
    },
  }
}

type SessionMark = Omit<Session, 'signingKey'>

// Opens one WebSocket, which cannot carry a signature.
export function createTickets(
  secret: string,
  counters: Counters,
  isActive: (session: SessionMark) => Promise<boolean>,
  now: () => Date,
) {
  const { issue, read } = createTokens(secret, 'dreamer-realtime', 60_000, now)

  return {
    issue: ({ id, userId, generation }: SessionMark) => issue(userId, { session: id, generation }),

    async use(ticket: string): Promise<string | null> {
      const claims = await read(ticket)
      if (!claims) return null
      const { session, generation, sub } = claims
      if (!(await isActive({ id: String(session), userId: sub, generation: Number(generation) }))) return null
      return (await counters.take({ id: `ticket:${claims.jti}`, limit: 1, expiresAt: claims.exp * 1000 })) ? sub : null
    },
  }
}

export function createSessions(secret: string, counters: Counters, now: () => Date) {
  if (secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters')
  const key = new TextEncoder().encode(secret)
  const claims = { issuer: 'dreamer', audience: 'dreamer' }

  const root = importSigningKey(secret)
  const deriveSigningKey = async (sessionId: string) => signText(await root, `signing:${sessionId}`)

  const endedId = ({ id }: SessionMark) => `ended:${id}`
  // Counts the generations that a session outlived, because it was the one that ended the others.
  const outlivedId = ({ id }: SessionMark) => `outlived:${id}`
  // Every sign-out on all devices starts a new generation, and older sessions stop working.
  const generationId = (userId: string) => `sessions:${userId}`
  const readGeneration = async (userId: string) => (await counters.read(generationId(userId))).get(generationId(userId)) ?? 0

  return {
    generationOf: readGeneration,

    async issue(userId: string, known: Partial<SessionMark> = {}) {
      const { id = crypto.randomUUID(), generation = await readGeneration(userId) } = known
      const issuedAt = Math.floor(now().getTime() / 1000)
      const token = await new SignJWT({ generation })
        .setProtectedHeader({ alg: 'HS256' })
        .setJti(id)
        .setSubject(userId)
        .setIssuer(claims.issuer)
        .setAudience(claims.audience)
        .setIssuedAt(issuedAt)
        .setExpirationTime(issuedAt + sessionLifetime)
        .sign(key)
      return { token, signingKey: await deriveSigningKey(id) }
    },

    async read(token: string): Promise<Session | null> {
      try {
        const { payload } = await jwtVerify(token, key, { ...claims, algorithms: ['HS256'], currentDate: now() })
        const { jti: id, sub: userId, generation = 0 } = payload
        if (!id || !userId) return null
        return { id, userId, signingKey: await importSigningKey(await deriveSigningKey(id)), generation: Number(generation) }
      } catch {
        return null
      }
    },

    async isActive(session: SessionMark): Promise<boolean> {
      const ids = [endedId(session), generationId(session.userId), outlivedId(session)]
      const counts = await counters.read(...ids)
      const [ended, current, outlived] = ids.map((id) => counts.get(id) ?? 0)
      return !ended && current === session.generation + outlived
    },

    async end(session: Session): Promise<void> {
      await counters.take({ id: endedId(session), limit: 1, expiresAt: now().getTime() + sessionLifetime * 1000 })
    },

    async endAll(userId: string, kept?: Session): Promise<void> {
      const forever = Number.MAX_SAFE_INTEGER
      const ids = [generationId(userId), ...(kept ? [outlivedId(kept)] : [])]
      await counters.take(...ids.map((id) => ({ id, limit: forever, expiresAt: forever })))
    },
  }
}
