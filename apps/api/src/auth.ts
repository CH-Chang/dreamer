import type { VerifiedIdentity } from '@dreamer/core'
import { importSigningKey, sha256Hex, signText } from '@dreamer/core/signing'
import { createRemoteJWKSet, jwtVerify, SignJWT } from 'jose'

export type VerifyIdentity = (credential: string, nonce?: string) => Promise<VerifiedIdentity>

export interface Session {
  id: string
  userId: string
  signingKey: CryptoKey
}

export const sessionLifetime = 60 * 60 * 24 * 30

const googleKeys = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'))

export const createGoogleVerifier =
  (clientIds: string[], keys: Parameters<typeof jwtVerify>[1] = googleKeys): VerifyIdentity =>
  async (credential, nonce = '') => {
    const { payload } = await jwtVerify(credential, keys, {
      algorithms: ['RS256'],
      audience: clientIds,
      issuer: ['https://accounts.google.com', 'accounts.google.com'],
      requiredClaims: ['exp', 'sub'],
    })
    if (payload.nonce !== undefined && payload.nonce !== (await sha256Hex(nonce))) throw new Error('Nonce does not match')
    return {
      subject: String(payload.sub),
      email: payload.email_verified === true && typeof payload.email === 'string' ? payload.email : null,
      name: String(payload.name ?? ''),
      photoUrl: typeof payload.picture === 'string' ? payload.picture : null,
    }
  }

export function createSessions(secret: string, now: () => Date) {
  if (secret.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters')
  const key = new TextEncoder().encode(secret)
  const claims = { issuer: 'dreamer', audience: 'dreamer' }

  const root = importSigningKey(secret)
  const deriveSigningKey = async (sessionId: string) => signText(await root, `signing:${sessionId}`)

  return {
    async issue(userId: string, id: string = crypto.randomUUID()) {
      const issuedAt = Math.floor(now().getTime() / 1000)
      const token = await new SignJWT()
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
        const { jti: id, sub: userId } = payload
        if (!id || !userId) return null
        return { id, userId, signingKey: await importSigningKey(await deriveSigningKey(id)) }
      } catch {
        return null
      }
    },
  }
}
