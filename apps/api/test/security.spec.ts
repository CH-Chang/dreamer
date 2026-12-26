import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { remove, save, type SecondStepRequest, type SecurityChange, type SecurityView } from '@dreamer/core'
import { createSqlCounters, createSqliteDriver, createSqlStore, migrate, type SqlStatement } from '@dreamer/storage/sql'
import type { PublicKeyCredentialCreationOptionsJSON, PublicKeyCredentialRequestOptionsJSON } from '@simplewebauthn/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { totpCodes, totpStep } from '../src/totp'
import { createAuthenticator, type Forgery } from './authenticator'
import type { AppOptions } from '../src/app'
import { createHarness, sign, type Session } from './harness'

type Creation = { options: PublicKeyCredentialCreationOptionsJSON }
type Request = { options: PublicKeyCredentialRequestOptionsJSON }

const minute = 60_000
const site = 'https://dreamer.example'
const nothing: SecurityView = { twoStep: false, totp: false, recoveryCodesLeft: 0, passkeys: [] }
const guess = 'aaaa-aaaa-aaaa'

afterEach(() => {
  vi.restoreAllMocks()
})

async function open(overrides: Partial<AppOptions> = {}) {
  const clock = { time: Date.now() }
  const driver = createSqliteDriver(new DatabaseSync(':memory:'))
  await migrate(driver)
  // D1 takes no more than 100 parameters in one query.
  const check = ({ sql, params }: SqlStatement) => expect(params.length, sql).toBeLessThanOrEqual(100)
  const store = createSqlStore({
    all: (statement) => (check(statement), driver.all(statement)),
    batch: (statements) => (statements.forEach(check), driver.batch(statements)),
  })
  const harness = createHarness({ store, counters: createSqlCounters(driver), now: () => new Date(clock.time), ...overrides })
  const { send, enter, signIn, get } = harness

  const post = async (path: string, value: object, session?: Session) => {
    const body = JSON.stringify(value)
    const date = new Date(clock.time).toISOString()
    return send(path, body, session ? await sign(path, body, session, { date }) : { 'Content-Type': 'application/json' })
  }
  const ask = async <T>(path: string, value: object = {}, session?: Session): Promise<T> => {
    const response = await post(path, value, session)
    const answer = await response.text()
    expect(response.status, `${path} ${answer}`).toBe(200)
    return JSON.parse(answer) as T
  }
  const refusal = async (path: string, value: object = {}, session?: Session) => {
    const response = await post(path, value, session)
    const { reason } = (await response.json()) as { reason?: string }
    return [response.status, reason]
  }
  const later = (time: number) => (clock.time += time)

  const google = async (name: string) => {
    const { nonce } = (await (await get('session/nonce')).json()) as { nonce: string }
    return { method: 'google', credential: name, nonce }
  }
  const signInAgain = async (name: string): Promise<Session> => {
    const response = await enter({ credential: name })
    const { signingKey } = (await response.json()) as Session
    return { cookie: response.headers.get('set-cookie')!.split(';')[0], signingKey }
  }
  const askSecond = async (name = 'alice') => {
    const response = await enter({ credential: name })
    expect(response.status).toBe(409)
    expect(response.headers.get('set-cookie')).toBeNull()
    const answer = (await response.json()) as { secondStep: SecondStepRequest }
    expect(answer).toEqual({
      message: '這個帳號開啟了兩步驟驗證，請更新到最新版本再登入',
      reason: 'needs_second_step',
      secondStep: { ticket: expect.any(String), methods: expect.any(Array) },
    })
    return answer.secondStep
  }
  const confirm = async (session: Session, answer: object) =>
    (await ask<{ confirmation: string }>('security/confirm', answer, session)).confirmation

  const codeFor = async (secret: string, drift = 0) => (await totpCodes(secret, [totpStep(new Date(clock.time)) + drift]))[0]
  // A code works once, so the next one is always of a later step.
  const nextCode = (secret: string) => {
    later(minute)
    return codeFor(secret)
  }

  const setUpTotp = async (session: Session, confirmation: string) => {
    const { secret, pending } = await ask<{ secret: string; pending: string }>('security/totp/begin', { confirmation }, session)
    const code = await nextCode(secret)
    return { secret, ...(await ask<SecurityChange>('security/totp/finish', { confirmation, pending, code }, session)) }
  }
  const beginPasskey = async (session: Session, confirmation: string) =>
    (await ask<Creation>('security/passkeys/begin', { confirmation }, session)).options
  const addPasskey = async (session: Session, confirmation: string, device = createAuthenticator(site), name = '手機') => {
    const options = await beginPasskey(session, confirmation)
    const passkey = device.create(options)
    const change = await ask<SecurityChange>('security/passkeys/finish', { confirmation, passkey, name }, session)
    return { device, passkey, options, ...change }
  }
  const challenge = async (value: object = {}, session?: Session) =>
    (await ask<Request>('passkeys/challenge', value, session)).options

  const withTotp = async (name = 'alice') => {
    const session = await signIn(name)
    const { secret, recoveryCodes } = await setUpTotp(session, await confirm(session, await google(name)))
    return { session, secret, recoveryCodes: recoveryCodes! }
  }
  const withPasskey = async (name = 'alice') => {
    const session = await signIn(name)
    const confirmation = await confirm(session, await google(name))
    return { session, confirmation, ...(await addPasskey(session, confirmation)) }
  }

  return {
    ...harness,
    store,
    clock,
    post,
    ask,
    refusal,
    later,
    google,
    signInAgain,
    askSecond,
    confirm,
    codeFor,
    nextCode,
    setUpTotp,
    beginPasskey,
    addPasskey,
    challenge,
    withTotp,
    withPasskey,
  }
}

describe('authenticator app', () => {
  it('creates the codes of RFC 6238', async () => {
    const times = [59, 1_111_111_109, 1_111_111_111, 1_234_567_890, 2_000_000_000, 20_000_000_000]
    const steps = times.map((time) => Math.floor(time / 30))
    const codes = ['287082', '081804', '050471', '005924', '279037', '353130']
    expect(await totpCodes('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', steps)).toEqual(codes)
  })

  it('switches two steps on, shows recovery codes once and keeps no secret readable', async () => {
    const { signIn, confirm, google, setUpTotp, ask, store } = await open()
    const alice = await signIn('alice')
    expect(await ask('security/read', {}, alice)).toEqual(nothing)
    const { secret, security, recoveryCodes } = await setUpTotp(alice, await confirm(alice, await google('alice')))
    expect(security).toEqual({ twoStep: true, totp: true, recoveryCodesLeft: 10, passkeys: [] })
    expect(new Set(recoveryCodes).size).toBe(10)
    for (const code of recoveryCodes!) expect(code).toMatch(/^[0-9a-z]{4}(-[0-9a-z]{4}){2}$/)

    const row = (await store.securities.get(alice.user.id))!
    const plain = recoveryCodes!.map((code) => code.replaceAll('-', ''))
    for (const hidden of [secret, ...plain]) expect(JSON.stringify(row)).not.toContain(hidden)
    expect(row.recovery_codes[0]).toBe(createHash('sha256').update(`recovery:${alice.user.id}:${plain[0]}`).digest('hex'))
    expect(JSON.stringify(await ask('security/read', {}, alice))).not.toContain(secret)
  })

  it('opens the secret of one person for nobody else', async () => {
    const { withTotp, signIn, store, askSecond, refusal, nextCode } = await open()
    const { session, secret } = await withTotp()
    const bob = await signIn('bob')
    const row = (await store.securities.get((session as typeof bob).user.id))!
    await store.commit([save('securities', { ...row, id: bob.user.id })])
    const { ticket } = await askSecond('bob')
    expect(await refusal('session/second', { ticket, method: 'totp', code: await nextCode(secret) })).toEqual([401, 'wrong_code'])
  })

  it('refuses a wrong code, and a secret that was begun elsewhere or too long ago', async () => {
    const { signIn, signInAgain, confirm, google, ask, refusal, codeFor, later, store } = await open()
    const alice = await signIn('alice')
    const confirmation = await confirm(alice, await google('alice'))
    const { secret, pending } = await ask<{ secret: string; pending: string }>('security/totp/begin', { confirmation }, alice)
    expect(await store.securities.count()).toBe(0)
    const code = await codeFor(secret)
    const near = await Promise.all([-1, 0, 1].map((drift) => codeFor(secret, drift)))
    const wrong = ['000000', '111111', '222222', '333333'].find((value) => !near.includes(value))
    expect(await refusal('security/totp/finish', { confirmation, pending, code: wrong }, alice)).toEqual([401, 'wrong_code'])

    const other = await signInAgain('alice')
    const theirs = { confirmation: await confirm(other, await google('alice')), pending, code }
    expect(await refusal('security/totp/finish', theirs, other)).toEqual([403, 'needs_confirmation'])

    later(9 * minute)
    const fresh = await confirm(alice, await google('alice'))
    later(2 * minute)
    const late = { confirmation: fresh, pending, code: await codeFor(secret) }
    expect(await refusal('security/totp/finish', late, alice)).toEqual([403, 'needs_confirmation'])
    expect(await store.securities.count()).toBe(0)
  })

  it('switches off and drops the recovery codes with the last method', async () => {
    const { withTotp, confirm, ask, nextCode, enter, store } = await open()
    const { session, secret } = await withTotp()
    const confirmation = await confirm(session, { method: 'totp', code: await nextCode(secret) })
    expect(await ask('security/totp/remove', { confirmation }, session)).toEqual(nothing)
    expect(await store.securities.find()).toMatchObject([{ two_step: false, totp_secret: '', recovery_codes: [] }])
    expect((await enter({ credential: 'alice' })).status).toBe(200)
  })
})

describe('second step', () => {
  it('asks after Google and starts a session with a code', async () => {
    const { withTotp, askSecond, post, nextCode, ask } = await open()
    const { secret, recoveryCodes } = await withTotp()
    const { ticket, methods } = await askSecond()
    expect(methods).toEqual(['totp', 'recovery'])
    const response = await post('session/second', { ticket, method: 'totp', code: await nextCode(secret) })
    expect(response.status).toBe(200)
    const { user, signingKey } = (await response.json()) as { user: object; signingKey: string }
    expect(user).toMatchObject({ handle: 'alice' })
    const session = { cookie: response.headers.get('set-cookie')!.split(';')[0], signingKey }
    expect(await ask('security/read', {}, session)).toMatchObject({ twoStep: true })

    const next = await askSecond()
    const answer = { ticket: next.ticket, method: 'recovery', code: recoveryCodes[0], bearer: true }
    const separate = await post('session/second', answer)
    expect(separate.headers.get('set-cookie')).toBeNull()
    expect(await separate.json()).toMatchObject({ token: expect.any(String), signingKey: expect.any(String) })
  })

  it('does not take a ticket or a confirmation for a session, nor a session for a ticket', async () => {
    const { withTotp, askSecond, send, refusal, confirm, nextCode } = await open()
    const { session, secret, recoveryCodes } = await withTotp()
    const { ticket } = await askSecond()
    const confirmation = await confirm(session, { method: 'totp', code: await nextCode(secret) })
    const { signingKey } = session
    for (const token of [ticket, confirmation]) {
      for (const forged of [{ token, signingKey }, { cookie: `__Host-session=${token}`, signingKey }]) {
        expect((await send('security/read', '{}', await sign('security/read', '{}', forged))).status).toBe(401)
      }
    }
    const own = session.cookie!.split('=')[1]
    for (const other of [own, confirmation, `${ticket}x`, '']) {
      const answer = { ticket: other, method: 'recovery', code: recoveryCodes[0] }
      expect(await refusal('session/second', answer)).toEqual([401, 'ticket_expired'])
      expect(await refusal('passkeys/challenge', { ticket: other })).toEqual([401, 'ticket_expired'])
    }
    for (const other of [own, ticket]) {
      expect(await refusal('security/recovery-codes', { confirmation: other }, session)).toEqual([403, 'needs_confirmation'])
    }
    expect((await refusal('session/second', { ticket, method: 'google', code: '1' }))[0]).toBe(400)
  })

  it('takes a ticket once, for ten minutes, and not after signing out everywhere', async () => {
    const { withTotp, askSecond, refusal, ask, later, post } = await open()
    const { session, recoveryCodes } = await withTotp()
    const { ticket } = await askSecond()
    const expired = [401, 'ticket_expired']
    await ask('session/second', { ticket, method: 'recovery', code: recoveryCodes[0] })
    const second = { method: 'recovery', code: recoveryCodes[1] }
    expect(await refusal('session/second', { ...second, ticket })).toEqual(expired)
    expect(await ask('security/read', {}, session)).toMatchObject({ recoveryCodesLeft: 9 })

    const old = await askSecond()
    later(10 * minute + 1000)
    expect(await refusal('session/second', { ...second, ticket: old.ticket })).toEqual(expired)

    const pending = await askSecond()
    expect((await post('session/end-all', {}, session)).status).toBe(200)
    expect(await refusal('session/second', { ...second, ticket: pending.ticket })).toEqual(expired)
  })

  it('takes a code once, also when it comes twice at the same time or confirms something else', async () => {
    const { withTotp, askSecond, post, refusal, nextCode, confirm } = await open()
    const { session, secret, recoveryCodes } = await withTotp()
    const twice = async (answer: object) => {
      const tickets = [await askSecond(), await askSecond()]
      const responses = await Promise.all(tickets.map(({ ticket }) => post('session/second', { ...answer, ticket })))
      return responses.map(({ status }) => status).sort()
    }
    const code = await nextCode(secret)
    expect(await twice({ method: 'totp', code })).toEqual([200, 401])
    expect(await refusal('security/confirm', { method: 'totp', code }, session)).toEqual([401, 'wrong_code'])

    expect(await twice({ method: 'recovery', code: recoveryCodes[3].toUpperCase().replaceAll('-', ' ') })).toEqual([200, 401])
    const last = { method: 'recovery', code: recoveryCodes[4] }
    await confirm(session, last)
    expect(await refusal('security/confirm', last, session)).toEqual([401, 'wrong_code'])
  })

  it('allows one step of drift each way and no more', async () => {
    const { withTotp, askSecond, post, codeFor, later } = await open()
    const { secret } = await withTotp()
    const statuses: number[] = []
    for (const drift of [-2, -1, 1, 2]) {
      later(5 * minute)
      const { ticket } = await askSecond()
      statuses.push((await post('session/second', { ticket, method: 'totp', code: await codeFor(secret, drift) })).status)
    }
    expect(statuses).toEqual([401, 200, 200, 401])
  })

  it('stops guessing in parallel after five tries per ticket', async () => {
    const { withTotp, askSecond, post, refusal, ask } = await open()
    const { recoveryCodes } = await withTotp()
    const { ticket } = await askSecond()
    const guesses = await Promise.all(
      Array.from({ length: 9 }, () => post('session/second', { ticket, method: 'recovery', code: guess })),
    )
    expect(guesses.map(({ status }) => status).sort()).toEqual([401, 401, 401, 401, 401, 429, 429, 429, 429])
    const right = { method: 'recovery', code: recoveryCodes[0] }
    expect(await refusal('session/second', { ...right, ticket })).toEqual([429, 'too_many_tries'])
    await ask('session/second', { ...right, ticket: (await askSecond()).ticket })
  })

  it('stops ten failed codes per person over all tickets and sessions, but no other way', async () => {
    const { withTotp, addPasskey, confirm, codeFor, ask, post, askSecond, challenge, later, refusal } = await open()
    const { session, secret, recoveryCodes } = await withTotp()
    const { device } = await addPasskey(session, await confirm(session, { method: 'recovery', code: recoveryCodes[1] }))
    const wrong = { method: 'totp', code: '000000' }
    const tickets = [await askSecond(), await askSecond()]
    const guesses = await Promise.all([
      ...tickets.flatMap(({ ticket }) => Array.from({ length: 4 }, () => post('session/second', { ...wrong, ticket }))),
      ...Array.from({ length: 6 }, () => post('security/confirm', wrong, session)),
    ])
    const statuses = guesses.map(({ status }) => status)
    expect(statuses.filter((status) => status === 401)).toHaveLength(10)
    expect(statuses.filter((status) => status === 429)).toHaveLength(4)

    const { ticket } = await askSecond()
    const right = async () => ({ method: 'totp', code: await codeFor(secret) })
    expect(await refusal('session/second', { ...(await right()), ticket })).toEqual([429, 'too_many_tries'])
    await ask('session/second', { ticket, method: 'passkey', passkey: device.get(await challenge({ ticket })) })
    await ask('session/second', { ticket: (await askSecond()).ticket, method: 'recovery', code: recoveryCodes[0] })

    later(15 * minute)
    await ask('session/second', { ...(await right()), ticket: (await askSecond()).ticket })
  })

  it('gives successful codes back, so signing in often stays possible', async () => {
    const { withTotp, askSecond, ask, confirm, codeFor, later } = await open()
    const { session, secret } = await withTotp()
    for (let count = 0; count < 12; count++) {
      later(30_000)
      const { ticket } = await askSecond()
      await ask('session/second', { ticket, method: 'totp', code: await codeFor(secret) })
    }
    later(30_000)
    await confirm(session, { method: 'totp', code: await codeFor(secret) })
  })
})

describe('second step, closed doors', () => {
  it('stops thirty failed codes a day, but not a recovery code', async () => {
    const { clock, withTotp, ask, refusal, codeFor, later } = await open()
    const day = 24 * 60 * minute
    clock.time = Math.ceil(clock.time / day) * day
    const { session, secret, recoveryCodes } = await withTotp()
    const wrong = { method: 'totp', code: '000000' }
    for (let count = 0; count < 30; count++) {
      if (count && count % 10 === 0) later(15 * minute)
      expect(await refusal('security/confirm', wrong, session)).toEqual([401, 'wrong_code'])
    }
    later(15 * minute)
    const right = async () => ({ method: 'totp', code: await codeFor(secret) })
    expect(await refusal('security/confirm', await right(), session)).toEqual([429, 'too_many_tries'])
    await ask('security/confirm', { method: 'recovery', code: recoveryCodes[0] }, session)
    later(day)
    await ask('security/confirm', await right(), session)
  })

  it('never lets Google alone in while the last method is swapped, or when none is left', async () => {
    const { withPasskey, ask, askSecond, store } = await open()
    const { session, confirmation, passkey } = await withPasskey()
    await ask('security/two-step', { confirmation, on: true }, session)
    const row = { ...(await store.securities.get(session.user.id))!, recovery_codes: [] }
    await store.commit([save('securities', row)])
    const count = store.passkeys.count.bind(store.passkeys)
    vi.spyOn(store.passkeys, 'count').mockImplementationOnce(async (filter) => {
      const after = { ...row, totp_secret: 'sealed', updated_at: '2030-01-01T00:00:00.000Z' }
      await store.commit([save('securities', after), remove('passkeys', passkey.id)])
      return count(filter)
    })
    expect((await askSecond()).methods).toEqual(['totp'])
    await store.commit([save('securities', { ...row, totp_secret: '' })])
    expect((await askSecond()).methods).toEqual([])
  })
})

describe('passkeys', () => {
  it('signs in without Google and counts as both steps', async () => {
    const { withPasskey, ask, challenge, post, store, clock } = await open()
    const { session, confirmation, device, options, security, recoveryCodes } = await withPasskey()
    expect(options).toMatchObject({
      rp: { id: 'dreamer.example', name: '夢貘' },
      attestation: 'none',
      excludeCredentials: [],
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    })
    expect(JSON.stringify(options)).not.toContain('@')
    expect([security.twoStep, recoveryCodes]).toEqual([false, null])
    await ask('security/two-step', { confirmation, on: true }, session)

    const request = await challenge()
    expect(request).toMatchObject({ rpId: 'dreamer.example', userVerification: 'required' })
    expect(request).not.toHaveProperty('allowCredentials')
    const response = await post('session/passkey', { passkey: device.get(request) })
    expect(response.headers.get('set-cookie')).toMatch(/^__Host-session=/)
    expect(await response.json()).toMatchObject({ user: { handle: 'alice' } })
    expect(await store.passkeys.find()).toMatchObject([{ counter: 1, used_at: new Date(clock.time).toISOString() }])
  })

  it('refuses every forged answer', async () => {
    const { withPasskey, addPasskey, challenge, refusal, ask } = await open()
    const { session, confirmation, device, passkey } = await withPasskey()
    await addPasskey(session, confirmation, device, '平板')
    const forgeries: Forgery[] = [
      { origin: 'https://evil.example' },
      { origin: 'https://dreamer.example.evil.example' },
      { origin: 'https://localhost' },
      { origin: 'capacitor://localhost' },
      { origin: `android:apk-key-hash:${Buffer.alloc(32, 0xcd).toString('base64url')}` },
      { rpId: 'evil.example' },
      { challenge: Buffer.from('made up').toString('base64url') },
      { type: 'webauthn.create' },
      { isVerified: false },
      { userHandle: Buffer.from('someone else').toString('base64url') },
      { signedBy: passkey.id },
    ]
    for (const forgery of forgeries) {
      const answer = { passkey: device.get(await challenge(), forgery) }
      expect(await refusal('session/passkey', answer), JSON.stringify(forgery)).toEqual([401, 'wrong_passkey'])
    }
    await ask('session/passkey', { passkey: device.get(await challenge()) })
  })

  it('accepts the other sites and the app that belong to this server', async () => {
    const { withPasskey, challenge, ask } = await open()
    const { device } = await withPasskey()
    const app = `android:apk-key-hash:${Buffer.alloc(32, 0xab).toString('base64url')}`
    for (const origin of ['https://pages.example', app]) {
      await ask('session/passkey', { passkey: device.get(await challenge(), { origin }) })
    }
  })

  it('takes an answer once and a challenge for five minutes', async () => {
    const { withPasskey, challenge, post, refusal, later } = await open()
    const { device } = await withPasskey()
    const answer = { passkey: device.get(await challenge()) }
    const both = await Promise.all([post('session/passkey', answer), post('session/passkey', answer)])
    expect(both.map(({ status }) => status).sort()).toEqual([200, 401])

    const request = await challenge()
    later(5 * minute + 1)
    expect(await refusal('session/passkey', { passkey: device.get(request) })).toEqual([401, 'wrong_passkey'])
  })

  it('takes a challenge only for the purpose, the ticket and the session it was made for', async () => {
    const { withPasskey, addPasskey, beginPasskey, post, confirm, ask, challenge, askSecond, refusal } = await open()
    const { session, confirmation, device } = await withPasskey()
    await ask('security/two-step', { confirmation, on: true }, session)
    const entered = await post('session/passkey', { passkey: device.get(await challenge()) })
    const { signingKey } = (await entered.json()) as Session
    const other = { cookie: entered.headers.get('set-cookie')!.split(';')[0], signingKey }
    const { ticket } = await askSecond()
    const { ticket: otherTicket } = await askSecond()
    const signIn = (passkey: object) => refusal('session/passkey', { passkey })
    const second = (passkey: object) => refusal('session/second', { ticket: otherTicket, method: 'passkey', passkey })
    const confirmOther = (passkey: object) => refusal('security/confirm', { method: 'passkey', passkey }, other)
    const attempts = [
      [{}, undefined, [second, confirmOther]],
      [{ ticket }, undefined, [signIn, second, confirmOther]],
      [{}, session, [signIn, second, confirmOther]],
    ] as const
    for (const [index, [value, asking, uses]] of attempts.entries()) {
      for (const [position, use] of uses.entries()) {
        const passkey = device.get(await challenge(value, asking))
        expect(await use(passkey), `${index} ${position}`).toEqual([401, 'wrong_passkey'])
      }
    }

    const confirmed = async (session: Session) =>
      confirm(session, { method: 'passkey', passkey: device.get(await challenge({}, session)) })
    const strong = await confirmed(session)
    const wrong = [
      { ...(await beginPasskey(session, strong)), challenge: (await challenge()).challenge },
      await beginPasskey(other, await confirmed(other)),
    ]
    for (const options of wrong) {
      const finish = { confirmation: strong, passkey: createAuthenticator(site).create(options), name: 'x' }
      expect(await refusal('security/passkeys/finish', finish, session)).toEqual([400, 'wrong_passkey'])
    }
    expect((await addPasskey(session, strong)).security.passkeys).toHaveLength(2)
  })

  it('refuses the passkey of someone else', async () => {
    const { withPasskey, beginPasskey, challenge, askSecond, ask, refusal } = await open()
    const alice = await withPasskey()
    await ask('security/two-step', { confirmation: alice.confirmation, on: true }, alice.session)
    const bob = await withPasskey('bob')

    const { ticket } = await askSecond()
    const request = await challenge({ ticket })
    expect(request.allowCredentials!.map(({ id }) => id)).toEqual([alice.passkey.id])
    const second = { ticket, method: 'passkey', passkey: bob.device.get(request) }
    expect(await refusal('session/second', second)).toEqual([401, 'unknown_passkey'])
    const theirs = { method: 'passkey', passkey: bob.device.get(await challenge({}, alice.session)) }
    expect(await refusal('security/confirm', theirs, alice.session)).toEqual([401, 'unknown_passkey'])

    const { id } = alice.passkey
    const { confirmation } = bob
    expect((await refusal('security/passkeys/rename', { id, name: 'x' }, bob.session))[0]).toBe(404)
    expect((await refusal('security/passkeys/remove', { id, confirmation }, bob.session))[0]).toBe(404)
    const { excludeCredentials } = await beginPasskey(bob.session, confirmation)
    expect(excludeCredentials!.map((excluded) => excluded.id)).toEqual([bob.passkey.id])
  })

  it('never lets a second account take over a registered passkey', async () => {
    const { withPasskey, signIn, confirm, google, beginPasskey, refusal, store } = await open()
    const alice = await withPasskey()
    const bob = await signIn('bob')
    const confirmation = await confirm(bob, await google('bob'))
    const forged = createAuthenticator(site).create(await beginPasskey(bob, confirmation))
    const attestation = Buffer.from(forged.response.attestationObject, 'base64url')
    const { id } = alice.passkey
    attestation.set(Buffer.from(id, 'base64url'), attestation.indexOf(Buffer.from(forged.id, 'base64url')))
    const response = { ...forged.response, attestationObject: attestation.toString('base64url') }
    const passkey = { ...forged, id, rawId: id, response }
    expect(await refusal('security/passkeys/finish', { confirmation, passkey, name: 'x' }, bob)).toEqual([409, 'passkey_exists'])
    expect(await store.passkeys.find()).toMatchObject([{ user_id: alice.session.user.id }])
  })

  it('refuses forged and unverified new passkeys, and an eleventh', async () => {
    const { signIn, confirm, google, beginPasskey, addPasskey, refusal, store } = await open()
    const alice = await signIn('alice')
    const confirmation = await confirm(alice, await google('alice'))
    const create = async (forgery: Forgery = {}) => {
      const passkey = createAuthenticator(site).create(await beginPasskey(alice, confirmation), forgery)
      return refusal('security/passkeys/finish', { confirmation, passkey, name: 'x' }, alice)
    }
    for (const forgery of [{ origin: 'https://evil.example' }, { rpId: 'evil.example' }, { isVerified: false }, { type: 'webauthn.get' }]) {
      expect(await create(forgery), JSON.stringify(forgery)).toEqual([400, 'wrong_passkey'])
    }
    expect(await store.passkeys.count()).toBe(0)
    for (let count = 0; count < 10; count++) await addPasskey(alice, confirmation)
    expect(await create()).toEqual([409, 'too_many_passkeys'])
  })

  it('refuses a counter that goes back only when both are above zero', async () => {
    const { withPasskey, challenge, ask, refusal, store } = await open()
    const { device } = await withPasskey()
    const use = async (counter: number) => ({ passkey: device.get(await challenge(), { counter }) })
    await ask('session/passkey', await use(5))
    for (const counter of [5, 4]) expect(await refusal('session/passkey', await use(counter))).toEqual([401, 'wrong_passkey'])
    await ask('session/passkey', await use(0))
    expect(await refusal('session/passkey', await use(3))).toEqual([401, 'wrong_passkey'])
    await ask('session/passkey', await use(6))
    expect(await store.passkeys.find()).toMatchObject([{ counter: 6 }])
  })

  it('renames without asking, and forgets a removed one at once', async () => {
    const { withPasskey, challenge, ask, refusal, confirm, enter } = await open()
    const { session, confirmation, device, passkey } = await withPasskey()
    const { id } = passkey
    const renamed = await ask<SecurityView>('security/passkeys/rename', { id, name: ' 舊手機 ' }, session)
    expect(renamed.passkeys).toMatchObject([{ id, name: '舊手機' }])
    for (const name of [' ', 'x'.repeat(41)]) {
      expect((await refusal('security/passkeys/rename', { id, name }, session))[0]).toBe(400)
    }
    await ask('security/two-step', { confirmation, on: true }, session)
    const strong = await confirm(session, { method: 'passkey', passkey: device.get(await challenge({}, session)) })
    const request = await challenge()
    expect(await ask('security/passkeys/remove', { confirmation: strong, id }, session)).toEqual(nothing)
    expect(await refusal('session/passkey', { passkey: device.get(request) })).toEqual([401, 'unknown_passkey'])
    expect((await enter({ credential: 'alice' })).status).toBe(200)
  })
})

describe('confirmation', () => {
  const changes = [
    ['totp/begin', {}],
    ['totp/finish', { pending: 'x', code: '123456' }],
    ['totp/remove', {}],
    ['passkeys/begin', {}],
    ['passkeys/remove', { id: 'x' }],
    ['two-step', { on: false }],
    ['recovery-codes', {}],
  ] as const
  const needed = [403, 'needs_confirmation']

  it('is needed for every change, from this session, this person and the last ten minutes', async () => {
    const { signIn, signInAgain, confirm, google, beginPasskey, refusal, later } = await open()
    const alice = await signIn('alice')
    const bob = await signIn('bob')
    const other = await signInAgain('alice')
    const old = await confirm(alice, await google('alice'))
    const passkey = createAuthenticator(site).create(await beginPasskey(alice, old))
    later(10 * minute + 1000)
    const theirs = [await confirm(bob, await google('bob')), await confirm(other, await google('alice'))]
    for (const [path, fields] of [...changes, ['passkeys/finish', { passkey, name: 'x' }] as const]) {
      for (const confirmation of [undefined, '', 'x', old, ...theirs]) {
        expect(await refusal(`security/${path}`, { ...fields, confirmation }, alice), path).toEqual(needed)
      }
      expect((await refusal(`security/${path}`, { ...fields, confirmation: old }))[0], path).toBe(401)
    }
  })

  it('takes Google only fresh, once, from the same person and while one step is enough', async () => {
    const { signIn, google, confirm, refusal, setUpTotp, nextCode, ask, later } = await open()
    const alice = await signIn('alice')
    await signIn('bob')
    const used = await google('alice')
    await confirm(alice, used)
    const old = await google('alice')
    later(31 * minute)
    for (const answer of [used, old, await google('bob'), await google('bad'), { ...(await google('alice')), nonce: 'made up' }]) {
      expect(await refusal('security/confirm', answer, alice)).toEqual([401, 'wrong_google'])
    }
    for (const method of ['totp', 'recovery']) {
      expect(await refusal('security/confirm', { method, code: '123456' }, alice)).toEqual([403, 'method_refused'])
    }

    const weak = await confirm(alice, await google('alice'))
    const { secret } = await setUpTotp(alice, weak)
    expect(await refusal('security/confirm', await google('alice'), alice)).toEqual([403, 'method_refused'])
    for (const [path, fields] of changes) {
      expect(await refusal(`security/${path}`, { ...fields, confirmation: weak }, alice), path).toEqual(needed)
    }
    const strong = await confirm(alice, { method: 'totp', code: await nextCode(secret) })
    expect((await ask<SecurityChange>('security/recovery-codes', { confirmation: strong }, alice)).recoveryCodes).toHaveLength(10)
  })
})

describe('switching', () => {
  it('needs a method, and makes new recovery codes only when going from off to on', async () => {
    const { signIn, confirm, google, ask, refusal, addPasskey, challenge } = await open()
    const alice = await signIn('alice')
    const confirmation = await confirm(alice, await google('alice'))
    expect(await refusal('security/two-step', { confirmation, on: true }, alice)).toEqual([409, 'needs_method'])
    expect(await refusal('security/recovery-codes', { confirmation }, alice)).toEqual([409, 'two_step_off'])
    const { device } = await addPasskey(alice, confirmation)
    const first = await ask<SecurityChange>('security/two-step', { confirmation, on: true }, alice)
    expect(first.recoveryCodes).toHaveLength(10)

    const strong = await confirm(alice, { method: 'passkey', passkey: device.get(await challenge({}, alice)) })
    const change = (path: string, fields: object = {}) =>
      ask<SecurityChange>(`security/${path}`, { ...fields, confirmation: strong }, alice)
    expect((await change('two-step', { on: true })).recoveryCodes).toBeNull()
    const renewed = await change('recovery-codes')
    const old = { method: 'recovery', code: first.recoveryCodes![0] }
    expect(await refusal('security/confirm', old, alice)).toEqual([401, 'wrong_code'])
    await confirm(alice, { method: 'recovery', code: renewed.recoveryCodes![0] })
    expect(await change('two-step', { on: false })).toMatchObject({
      recoveryCodes: null,
      security: { twoStep: false, recoveryCodesLeft: 0, passkeys: [{ name: '手機' }] },
    })
    const on = await change('two-step', { on: true })
    expect(on.recoveryCodes).toHaveLength(10)
    expect(on.recoveryCodes).not.toEqual(renewed.recoveryCodes)
  })

  it('never ends with two steps on and no method, whichever session wins', async () => {
    for (let round = 0; round < 6; round++) {
      const { withPasskey, signInAgain, confirm, google, post, ask } = await open()
      const { session, confirmation, passkey } = await withPasskey()
      const other = await signInAgain('alice')
      const theirs = await confirm(other, await google('alice'))
      const calls = [
        () => post('security/two-step', { confirmation, on: true }, session),
        () => post('security/passkeys/remove', { confirmation: theirs, id: passkey.id }, other),
      ]
      await Promise.all((round % 2 ? calls : calls.reverse()).map((call) => call()))
      const { twoStep, passkeys, recoveryCodesLeft } = await ask<SecurityView>('security/read', {}, session)
      expect([twoStep, recoveryCodesLeft]).toEqual(passkeys.length ? [true, 10] : [false, 0])
    }
  })
})

describe('other sessions', () => {
  const asSession = (response: Response, { signingKey, token }: Session): Session =>
    token ? { token, signingKey } : { cookie: response.headers.get('set-cookie')!.split(';')[0], signingKey }

  it.each(['totp', 'passkey'])('end when two steps go on by %s, while the one in use stays', async (method) => {
    for (const bearer of [false, true]) {
      const { signIn, enter, signInAgain, confirm, google, setUpTotp, addPasskey, ask, post } = await open()
      await signIn('alice')
      const entered = await enter({ credential: 'alice', bearer })
      const session = asSession(entered, (await entered.json()) as Session)
      const others = [await signInAgain('alice'), await signInAgain('alice')]
      const confirmation = await confirm(session, await google('alice'))
      if (method === 'totp') await setUpTotp(session, confirmation)
      else {
        await addPasskey(session, confirmation)
        expect((await post('security/read', {}, others[0])).status).toBe(200)
        await ask('security/two-step', { confirmation, on: true }, session)
      }
      for (const other of others) {
        const response = await post('security/read', {}, other)
        expect([response.status, await response.json()]).toEqual([401, { message: '登入已失效，請重新登入' }])
      }
      expect(await ask('security/read', {}, session)).toMatchObject({ twoStep: true })
      const renewed = await post('session/renew', {}, session)
      const next = asSession(renewed, (await renewed.json()) as Session)
      await ask('security/read', {}, next)
      expect((await post('session/end-all', {}, next)).status).toBe(200)
      for (const ended of [session, next]) expect((await post('security/read', {}, ended)).status).toBe(401)
    }
  })

  it('end also when Google let them in while two steps were going on', async () => {
    const { withPasskey, signInAgain, ask, post, store } = await open()
    const { session, confirmation } = await withPasskey()
    const read = store.securities.get.bind(store.securities)
    vi.spyOn(store.securities, 'get').mockImplementationOnce(async (key) => {
      const before = await read(key)
      await ask('security/two-step', { confirmation, on: true }, session)
      return before
    })
    expect((await post('security/read', {}, await signInAgain('alice'))).status).toBe(401)
  })

  it('lose their sockets and their tickets', async () => {
    const connect = vi.fn(async () => new Response(null, { status: 200 }))
    const close = vi.fn(async () => {})
    const { withPasskey, signInAgain, ask, get } = await open({ realtime: { connect, close, signal: async () => {} } })
    const { session, confirmation } = await withPasskey()
    const other = await signInAgain('alice')
    const ticketOf = async (owner: Session) => (await ask<{ ticket: string }>('realtime', {}, owner)).ticket
    const connected = async (ticket: string) =>
      (await get(`realtime?ticket=${ticket}`, undefined, { Upgrade: 'websocket', Origin: site })).status
    const tickets = [await ticketOf(other), await ticketOf(session)]
    await ask('security/two-step', { confirmation, on: true }, session)
    expect(close).toHaveBeenCalledExactlyOnceWith(session.user.id)
    expect([await connected(tickets[0]), await connected(tickets[1])]).toEqual([401, 200])

    const late = await ticketOf(session)
    await ask('session/end-all', {}, session)
    expect(await connected(late)).toBe(401)
  })
})

describe('lost answers', () => {
  it('leave a way to new recovery codes with the method just added', async () => {
    for (const method of ['totp', 'passkey']) {
      const { signIn, confirm, google, setUpTotp, addPasskey, ask, refusal, challenge, nextCode } = await open()
      const alice = await signIn('alice')
      const weak = await confirm(alice, await google('alice'))
      let answer: object
      if (method === 'totp') {
        const { secret } = await setUpTotp(alice, weak)
        answer = { method, code: await nextCode(secret) }
      } else {
        const { device } = await addPasskey(alice, weak)
        await ask('security/two-step', { confirmation: weak, on: true }, alice)
        answer = { method, passkey: device.get(await challenge({}, alice)) }
      }
      expect(await refusal('security/two-step', { confirmation: weak, on: true }, alice)).toEqual([403, 'needs_confirmation'])
      expect(await ask('security/read', {}, alice)).toMatchObject({ twoStep: true, recoveryCodesLeft: 10 })
      const confirmation = await confirm(alice, answer)
      const { recoveryCodes } = await ask<SecurityChange>('security/recovery-codes', { confirmation }, alice)
      await confirm(alice, { method: 'recovery', code: recoveryCodes![0] })
    }
  })
})

describe('account', () => {
  it('is deleted with two steps on only after a confirmation', async () => {
    const { signIn, withTotp, signInAgain, confirm, google, nextCode, post, refusal, store, later } = await open()
    const { session, secret } = await withTotp()
    const bob = await signIn('bob')
    const theirs = await confirm(bob, await google('bob'))
    const old = await confirm(session, { method: 'totp', code: await nextCode(secret) })
    later(10 * minute + 1000)
    for (const args of [['alice'], ['alice', ''], ['alice', theirs], ['alice', old]]) {
      expect(await refusal('users/deleteAccount', args, session)).toEqual([403, 'needs_confirmation'])
    }
    expect(await store.users.count()).toBe(2)
    const confirmation = await confirm(session, { method: 'totp', code: await nextCode(secret) })
    expect((await post('users/deleteAccount', ['alice', confirmation], session)).status).toBe(200)
    expect((await post('users/deleteAccount', ['bob'], await signInAgain('bob'))).status).toBe(200)
    expect(await store.users.count()).toBe(0)
  })

  it('keeps the state to its owner, and names passkeys but no secrets in the export', async () => {
    const { withPasskey, setUpTotp, call, signIn, promote, store } = await open()
    const { session, confirmation, passkey } = await withPasskey()
    const { secret } = await setUpTotp(session, confirmation)
    const row = (await store.securities.get(session.user.id))!
    const saved = JSON.stringify(await call('users/exportData', [], session))
    expect(JSON.parse(saved).security).toEqual({
      two_step: true,
      passkeys: [{ name: '手機', created_at: expect.any(String), used_at: '' }],
    })
    for (const hidden of [secret, row.totp_secret, passkey.id, ...row.recovery_codes]) expect(saved).not.toContain(hidden)
    const admin = await signIn('keeper')
    await promote(admin)
    const seen = JSON.stringify([await call('users/author', ['alice'], admin), await call('users/profile', [], session)])
    expect(seen).not.toMatch(/two_?step|totp|passkey|recovery/i)
  })

  it('leaves nothing behind, also after signing up again', async () => {
    const { withPasskey, setUpTotp, askSecond, call, store, ask, confirm, signIn, challenge, refusal } = await open()
    const { session, confirmation, device } = await withPasskey()
    const { recoveryCodes } = await setUpTotp(session, confirmation)
    const strong = await confirm(session, { method: 'recovery', code: recoveryCodes![1] })
    const { ticket } = await askSecond()
    const request = await challenge()
    await call('users/deleteAccount', ['alice', strong], session)
    expect([await store.securities.count(), await store.passkeys.count()]).toEqual([0, 0])
    const second = { ticket, method: 'recovery', code: recoveryCodes![0] }
    expect(await refusal('session/passkey', { passkey: device.get(request) })).toEqual([401, 'unknown_passkey'])
    expect(await refusal('session/second', second)).toEqual([401, 'ticket_expired'])

    const back = await signIn('alice')
    expect(back.user.id).toBe(session.user.id)
    expect(await ask('security/read', {}, back)).toEqual(nothing)
    expect(await refusal('security/totp/begin', { confirmation }, back)).toEqual([403, 'needs_confirmation'])
    expect(await refusal('session/second', second)).toEqual([401, 'ticket_expired'])
    expect(await refusal('session/passkey', { passkey: device.get(await challenge()) })).toEqual([401, 'unknown_passkey'])
  })

  it('leaves nothing behind when a passkey is added during the deletion', async () => {
    const { signIn, confirm, google, beginPasskey, post, store } = await open()
    const alice = await signIn('alice')
    const confirmation = await confirm(alice, await google('alice'))
    const passkey = createAuthenticator(site).create(await beginPasskey(alice, confirmation))
    const [deleted] = await Promise.all([
      post('users/deleteAccount', ['alice'], alice),
      post('security/passkeys/finish', { confirmation, passkey, name: 'x' }, alice),
    ])
    expect(deleted.status).toBe(200)
    expect([await store.securities.count(), await store.passkeys.count()]).toEqual([0, 0])
  })

  it('never writes codes, secrets or passkey answers to the log', async () => {
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((name) => vi.spyOn(console, name))
    const { withPasskey, setUpTotp, askSecond, refusal, challenge } = await open()
    const { session, confirmation, device } = await withPasskey()
    await setUpTotp(session, confirmation)
    const { ticket } = await askSecond()
    await refusal('session/second', { ticket, method: 'recovery', code: guess })
    await refusal('session/passkey', { passkey: device.get(await challenge(), { rpId: 'evil.example' }) })
    for (const log of logs) expect(log).not.toHaveBeenCalled()
  })
})
