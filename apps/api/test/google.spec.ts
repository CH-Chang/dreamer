import { sha256Hex } from '@dreamer/core/signing'
import { exportPKCS8, generateKeyPair, jwtVerify, SignJWT } from 'jose'
import { describe, expect, it } from 'vitest'
import { createGoogleVerifier } from '../src/auth'
import { createServiceAccount } from '../src/service-account'
import { createHarness } from './harness'

const keys = await generateKeyPair('RS256', { extractable: true })

describe('Google identity', () => {
  const issue = (claims: Record<string, unknown> = {}, key = keys.privateKey) =>
    new SignJWT({
      iss: 'https://accounts.google.com',
      aud: 'client',
      exp: Date.now() / 1000 + 600,
      sub: '1234',
      email: 'alice@example.com',
      email_verified: true,
      name: 'Alice',
      ...claims,
    })
      .setProtectedHeader({ alg: 'RS256' })
      .sign(key)
  const { post } = createHarness({ verifiers: { google: createGoogleVerifier(['other', 'client'], keys.publicKey) } })
  const signIn = async (credential: string) =>
    (await post('session', { provider: 'google', credential, acceptedTerms: true })).status

  it('accepts a token for any configured client', async () => {
    expect(await signIn(await issue())).toBe(200)
    expect(await signIn(await issue({ aud: 'other' }))).toBe(200)
  })

  it('refuses a wrong audience, issuer or key, an old token and one without a subject', async () => {
    const stranger = await generateKeyPair('RS256')
    for (const credential of [
      await issue({ aud: 'another-app' }),
      await issue({ iss: 'https://evil.example' }),
      await issue({}, stranger.privateKey),
      await issue({ exp: Date.now() / 1000 - 600 }),
      await issue({ sub: undefined }),
    ]) {
      expect(await signIn(credential)).toBe(401)
    }
  })
})

describe('Google account', () => {
  const issue = (claims: Record<string, unknown>) =>
    new SignJWT({ iss: 'https://accounts.google.com', aud: 'client', exp: Date.now() / 1000 + 600, sub: '1', ...claims })
      .setProtectedHeader({ alg: 'RS256' })
      .sign(keys.privateKey)
  const verify = createGoogleVerifier(['client'], keys.publicKey)

  it('reports an email only when Google verified it', async () => {
    const email = 'alice@example.com'
    expect(await verify(await issue({ email, email_verified: true }))).toMatchObject({ subject: '1', email })
    expect(await verify(await issue({ email, email_verified: false }))).toMatchObject({ subject: '1', email: null })
    expect(await verify(await issue({}))).toMatchObject({ subject: '1', email: null })
  })

  it('needs the raw nonce of a token that carries one', async () => {
    const credential = await issue({ nonce: await sha256Hex('raw') })
    expect(await verify(credential, 'raw')).toMatchObject({ subject: '1' })
    for (const nonce of [undefined, 'other', await sha256Hex('raw')]) await expect(verify(credential, nonce)).rejects.toThrow()
  })
})

describe('service account', () => {
  it('signs once, reuses the token and renews a rejected or old one', async () => {
    let time = Date.now()
    let issued = 0
    const { email, getAccessToken } = createServiceAccount(
      JSON.stringify({ client_email: 'bot@example.com', private_key: await exportPKCS8(keys.privateKey) }),
      async (url, init) => {
        const assertion = (init!.body as URLSearchParams).get('assertion')!
        const { payload } = await jwtVerify(assertion, keys.publicKey, {
          audience: String(url),
          issuer: 'bot@example.com',
          currentDate: new Date(time),
        })
        expect(String(payload.scope).split(' ')).toHaveLength(3)
        return Response.json({ access_token: `token-${++issued}`, expires_in: 3600 })
      },
      () => new Date(time),
    )
    expect(email).toBe('bot@example.com')
    expect([await getAccessToken(), await getAccessToken()]).toEqual(['token-1', 'token-1'])
    expect(await getAccessToken('token-1')).toBe('token-2')
    time += 3_600_000
    expect(await getAccessToken()).toBe('token-3')
  })
})
