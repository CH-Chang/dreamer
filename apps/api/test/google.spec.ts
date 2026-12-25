import { bindNonce } from '@dreamer/core/signing'
import { exportPKCS8, generateKeyPair, jwtVerify, SignJWT } from 'jose'
import { describe, expect, it } from 'vitest'
import { createGoogleVerifier } from '../src/auth'
import { createServiceAccount } from '../src/service-account'
import { createHarness } from './harness'

const keys = await generateKeyPair('RS256', { extractable: true })

describe('Google identity', () => {
  const issue = (claims: Record<string, unknown>, key = keys.privateKey) =>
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
  const { get, post } = createHarness({ verifiers: { google: createGoogleVerifier(['other', 'client'], keys.publicKey) } })
  const origin = 'https://dreamer.example'
  const getNonce = async () => ((await (await get('session/nonce')).json()) as { nonce: string }).nonce
  const signIn = async (claims: Record<string, unknown> = {}, key?: CryptoKey) => {
    const nonce = await getNonce()
    const credential = await issue({ nonce: await bindNonce(origin, nonce), ...claims }, key)
    return (await post('session', { provider: 'google', credential, nonce, acceptedTerms: true })).status
  }

  it('accepts a token for any configured client', async () => {
    expect(await signIn()).toBe(200)
    expect(await signIn({ aud: 'other' })).toBe(200)
  })

  it('refuses a wrong audience, issuer or key, an old token and one without a subject', async () => {
    const stranger = await generateKeyPair('RS256')
    expect(await signIn({}, stranger.privateKey)).toBe(401)
    for (const claims of [
      { aud: 'another-app' },
      { iss: 'https://evil.example' },
      { exp: Date.now() / 1000 - 600 },
      { sub: undefined },
    ]) {
      expect(await signIn(claims)).toBe(401)
    }
  })

  it('refuses a token that another server asked for, even with a nonce from here', async () => {
    const nonce = await getNonce()
    for (const signed of [undefined, nonce, await bindNonce('https://evil.example', nonce)]) {
      const credential = await issue({ nonce: signed })
      expect((await post('session', { provider: 'google', credential, nonce, acceptedTerms: true })).status).toBe(401)
    }
  })

  it('accepts a nonce once, but keeps it for the consent that follows', async () => {
    const nonce = await getNonce()
    const credential = await issue({ sub: 'new', nonce: await bindNonce(origin, nonce) })
    const enter = async (acceptedTerms: boolean) =>
      (await post('session', { provider: 'google', credential, nonce, acceptedTerms })).status
    expect(await enter(false)).toBe(409)
    expect(await enter(true)).toBe(200)
    expect(await enter(true)).toBe(401)
  })

  it('refuses a missing, forged or old nonce', async () => {
    let time = Date.now()
    const harness = createHarness({ now: () => new Date(time) })
    const { nonce } = (await (await harness.get('session/nonce')).json()) as { nonce: string }
    const enter = async (value?: string) =>
      (await harness.post('session', { provider: 'google', credential: 'alice', nonce: value, acceptedTerms: true })).status
    expect(await enter()).toBe(400)
    expect(await enter('')).toBe(401)
    expect(await enter(nonce.replace(/^\d+/, (expiry) => String(Number(expiry) + 1)))).toBe(401)
    time += 31 * 60_000
    expect(await enter(nonce)).toBe(401)
  })
})

describe('Google account', () => {
  const issue = (claims: Record<string, unknown>) =>
    new SignJWT({ iss: 'https://accounts.google.com', aud: 'client', exp: Date.now() / 1000 + 600, sub: '1', ...claims })
      .setProtectedHeader({ alg: 'RS256' })
      .sign(keys.privateKey)
  const verify = createGoogleVerifier(['client'], keys.publicKey)
  const nonce = 'expected'

  it('reports an email only when Google verified it', async () => {
    const email = 'alice@example.com'
    expect(await verify(await issue({ nonce, email, email_verified: true }), [nonce])).toMatchObject({ subject: '1', email })
    expect(await verify(await issue({ nonce, email, email_verified: false }), [nonce])).toMatchObject({ subject: '1', email: null })
    expect(await verify(await issue({ nonce }), [nonce])).toMatchObject({ subject: '1', email: null })
  })

  it('needs an expected nonce', async () => {
    const credential = await issue({ nonce: 'b' })
    expect(await verify(credential, ['a', 'b'])).toMatchObject({ subject: '1' })
    await expect(verify(credential, ['a'])).rejects.toThrow()
    await expect(verify(await issue({}), ['a'])).rejects.toThrow()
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
