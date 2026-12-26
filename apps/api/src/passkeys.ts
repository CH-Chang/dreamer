import type { Counters, NewPasskey, Passkey, SecurityUsecases, User } from '@dreamer/core'
import { importSigningKey, isSameText, sha256Hex, signText } from '@dreamer/core/signing'
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server'
import { base64url } from 'jose'
import { ApiError } from './errors'
import { passkeyOrigins, type Origins } from './well-known'

export const SITE_NAME = '夢貘'

const challengeLifetime = 5 * 60_000
const algorithms = [-7, -8, -257]

interface PasskeyOptions extends Origins {
  secret: string
  counters: Counters
  security: SecurityUsecases
  now: () => Date
}

const wrongPasskey = (status: 400 | 401) =>
  new ApiError(status, '通行密鑰驗證失敗，請再試一次', { reason: 'wrong_passkey' })

const descriptor = ({ id, transports }: Passkey) => ({ id, transports: transports as AuthenticatorTransport[] })

// Tells the device which passkeys belong together, and tells nobody whose they are.
const userHandle = async (userId: string) =>
  Uint8Array.from((await sha256Hex(`passkey-user:${userId}`)).match(/../g)!, (pair) => parseInt(pair, 16))

export function createPasskeys({ secret, counters, security, now, ...origins }: PasskeyOptions) {
  const rpID = new URL(origins.publicOrigins[0]).hostname
  const expectedOrigin = [
    ...passkeyOrigins(origins),
    ...origins.androidCertificates.map(
      (certificate) =>
        `android:apk-key-hash:${base64url.encode(Uint8Array.from(certificate.match(/../g)!, (pair) => parseInt(pair, 16)))}`,
    ),
  ]
  const root = importSigningKey(secret)
  const seal = async (purpose: string, content: string) =>
    `${content}.${await signText(await root, `passkey:${purpose}:${content}`)}`

  const createChallenge = (purpose: string) =>
    seal(purpose, `${now().getTime() + challengeLifetime}.${crypto.randomUUID()}`)

  const spendChallenge = (purpose: string) => async (encoded: string) => {
    const challenge = new TextDecoder().decode(base64url.decode(encoded))
    const content = challenge.slice(0, challenge.lastIndexOf('.'))
    const expiresAt = parseInt(content)
    if (!isSameText(challenge, await seal(purpose, content)) || expiresAt < now().getTime()) return false
    return counters.take({ id: `passkey:${content}`, limit: 1, expiresAt })
  }

  const expected = (purpose: string) => ({
    expectedChallenge: spendChallenge(purpose),
    expectedOrigin,
    expectedRPID: rpID,
    requireUserVerification: true,
  })

  return {
    // Without a person the device offers every passkey it has for this site.
    async request(purpose: string, userId?: string) {
      const passkeys = userId && (await security.listPasskeys(userId))
      return generateAuthenticationOptions({
        rpID,
        challenge: await createChallenge(purpose),
        timeout: challengeLifetime,
        userVerification: 'required',
        ...(passkeys && { allowCredentials: passkeys.map(descriptor) }),
      })
    },

    // Resolves to the id of the owner, who has to be the given person if there is one.
    async verify(purpose: string, answer: AuthenticationResponseJSON, userId?: string): Promise<string> {
      const passkey = await security.findPasskey(answer.id)
      if (!passkey || (userId && passkey.user_id !== userId)) {
        throw new ApiError(401, '這把通行密鑰已經不能使用，請改用其他方式', { reason: 'unknown_passkey' })
      }
      const { userHandle: handle } = answer.response
      const isOwner = !handle || isSameText(handle, base64url.encode(await userHandle(passkey.user_id)))
      const result =
        isOwner &&
        (await verifyAuthenticationResponse({
          ...expected(purpose),
          response: answer,
          // Synced passkeys always answer zero, so spendPasskey compares the counters.
          credential: { id: passkey.id, publicKey: new Uint8Array(base64url.decode(passkey.public_key)), counter: 0 },
        }).catch(() => null))
      if (!result || !result.verified) throw wrongPasskey(401)
      const { newCounter, credentialBackedUp } = result.authenticationInfo
      if (!(await security.spendPasskey(passkey, newCounter, credentialBackedUp))) throw wrongPasskey(401)
      return passkey.user_id
    },

    async creation(purpose: string, { id, handle, name }: User) {
      return generateRegistrationOptions({
        rpName: SITE_NAME,
        rpID,
        userID: await userHandle(id),
        userName: handle,
        userDisplayName: name,
        challenge: await createChallenge(purpose),
        timeout: challengeLifetime,
        attestationType: 'none',
        authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        excludeCredentials: (await security.listPasskeys(id)).map(descriptor),
        supportedAlgorithmIDs: algorithms,
      })
    },

    async read(purpose: string, answer: RegistrationResponseJSON): Promise<Omit<NewPasskey, 'name'>> {
      const result = await verifyRegistrationResponse({
        ...expected(purpose),
        response: answer,
        supportedAlgorithmIDs: algorithms,
      }).catch(() => null)
      if (!result?.verified) throw wrongPasskey(400)
      const { credential, credentialBackedUp } = result.registrationInfo
      return {
        id: credential.id,
        public_key: base64url.encode(credential.publicKey),
        counter: credential.counter,
        transports: answer.response.transports ?? [],
        backed_up: credentialBackedUp,
      }
    },
  }
}
