import type { SecurityChange, SecurityUsecases, User } from '@dreamer/core'
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server'
import type { Context, Hono } from 'hono'
import { z } from 'zod'
import type { Session } from './auth'
import { ApiError } from './errors'
import type { createLimits } from './limits'
import { SITE_NAME, type createPasskeys } from './passkeys'
import { confirmPurpose, createPurpose, secondPurpose, type createSecondStep } from './second-step'
import { totpUri } from './totp'

export interface Credential {
  provider: string
  credential: string
  nonce: string
}

interface Options {
  security: SecurityUsecases
  passkeys: ReturnType<typeof createPasskeys>
  secondStep: ReturnType<typeof createSecondStep>
  requireRate: ReturnType<typeof createLimits>['requireRate']
  addressOf: (c: Context) => string
  requireSession: (c: Context) => Promise<{ session: Session; user: User; input: unknown }>
  // Answers a signed-in person with the user and a new session.
  welcome: (c: Context, userId: string, bearer?: boolean) => Promise<Response>
  // Rejects a sign-in that is not fresh, or not of this person.
  requireOwn: (userId: string, credential: Credential) => Promise<void>
  endOthers: (c: Context, userId: string, kept: Session) => Promise<void>
  parse: <T>(schema: z.ZodType<T>, input: unknown) => T
}

const identifier = z.string().regex(/^[\w-]{1,1500}$/)
const text = z.string().max(65_536)
const passkeyFields = { id: identifier, rawId: identifier, type: z.literal('public-key'), clientExtensionResults: z.looseObject({}) }

const loginPasskey = z.object({
  ...passkeyFields,
  response: z.object({ clientDataJSON: text, authenticatorData: text, signature: text, userHandle: text.nullish() }),
}) as unknown as z.ZodType<AuthenticationResponseJSON>

const newPasskey = z.object({
  ...passkeyFields,
  response: z.object({
    clientDataJSON: text,
    attestationObject: text,
    transports: z.array(z.string().max(20)).max(10).optional(),
  }),
}) as unknown as z.ZodType<RegistrationResponseJSON>

const code = z.string().min(1).max(40)
const answers = [
  z.object({ method: z.enum(['totp', 'recovery']), code }),
  z.object({ method: z.literal('passkey'), passkey: loginPasskey }),
] as const
const bearer = z.boolean().optional()
const token = z.string().max(2048)
const confirmed = z.object({ confirmation: token.default('') })

const schemas = {
  challenge: z.object({ ticket: token.optional() }),
  second: z.intersection(z.object({ ticket: token, bearer }), z.union(answers)),
  passkey: z.object({ passkey: loginPasskey, bearer }),
  confirm: z.union([
    ...answers,
    z.object({ method: z.literal('google'), credential: z.string().min(1).max(8192), nonce: z.string().max(200) }),
  ]),
  confirmed,
  totp: confirmed.extend({ pending: z.string().max(500), code }),
  newPasskey: confirmed.extend({ passkey: newPasskey, name: z.string().max(200) }),
  rename: z.object({ id: identifier, name: z.string().max(200) }),
  removal: confirmed.extend({ id: identifier }),
  twoStep: confirmed.extend({ on: z.boolean() }),
}

const SIGN_IN = 'sign-in'

export function addSecurityRoutes(
  app: Hono,
  { security, passkeys, secondStep, requireRate, addressOf, requireSession, welcome, requireOwn, endOthers, parse }: Options,
) {
  const readJson = (c: Context): Promise<unknown> => c.req.json().catch(() => null)

  app.post('/passkeys/challenge', async (c) => {
    if (c.req.header('X-Signature')) {
      const { session } = await requireSession(c)
      return c.json({ options: await passkeys.request(confirmPurpose(session), session.userId) })
    }
    await requireRate('address', addressOf(c))
    const { ticket } = parse(schemas.challenge, await readJson(c))
    if (ticket === undefined) return c.json({ options: await passkeys.request(SIGN_IN) })
    const { id, userId } = await secondStep.readTicket(ticket)
    return c.json({ options: await passkeys.request(secondPurpose(id), userId) })
  })

  app.post('/session/second', async (c) => {
    await requireRate('session', addressOf(c))
    const { ticket, bearer, ...answer } = parse(schemas.second, await readJson(c))
    return welcome(c, await secondStep.finish(ticket, answer), bearer)
  })

  app.post('/session/passkey', async (c) => {
    await requireRate('session', addressOf(c))
    const { passkey, bearer } = parse(schemas.passkey, await readJson(c))
    return welcome(c, await passkeys.verify(SIGN_IN, passkey), bearer)
  })

  app.post('/security/read', async (c) => {
    const { user } = await requireSession(c)
    return c.json(await security.read(user.id))
  })

  app.post('/security/confirm', async (c) => {
    const { session, user, input } = await requireSession(c)
    await requireRate('write', user.id)
    const answer = parse(schemas.confirm, input)
    const { method } = answer
    const refused = (await security.isOn(user.id)) ? method === 'google' : method === 'totp' || method === 'recovery'
    if (refused) throw new ApiError(403, '請改用其他方式確認', { reason: 'method_refused' })
    if (method === 'google') await requireOwn(user.id, { provider: method, ...answer })
    else await secondStep.prove(user.id, answer, confirmPurpose(session))
    return c.json({ confirmation: await secondStep.confirm(session, method) })
  })

  const requireConfirmed = async <T extends { confirmation: string }>(c: Context, schema: z.ZodType<T>) => {
    const { session, user, input } = await requireSession(c)
    await requireRate('write', user.id)
    const fields = parse(schema, input)
    const proof = await secondStep.requireConfirmation(session, fields.confirmation)
    return { session, user, proof, ...fields }
  }

  // The other sessions may have started without a second step.
  const answerSwitch = async (c: Context, session: Session, change: SecurityChange) => {
    if (change.recoveryCodes) await endOthers(c, session.userId, session)
    return c.json(change)
  }

  app.post('/security/totp/begin', async (c) => {
    const { session, user } = await requireConfirmed(c, schemas.confirmed)
    const { secret, pending } = await secondStep.beginTotp(session)
    return c.json({ secret, uri: totpUri(secret, SITE_NAME, user.handle), pending })
  })

  app.post('/security/totp/finish', async (c) => {
    const { session, user, proof, pending, code } = await requireConfirmed(c, schemas.totp)
    const sealed = await secondStep.finishTotp(session, pending, code)
    return answerSwitch(c, session, await security.setTotp(user.id, proof, sealed))
  })

  app.post('/security/totp/remove', async (c) => {
    const { user, proof } = await requireConfirmed(c, schemas.confirmed)
    return c.json((await security.removeTotp(user.id, proof)).security)
  })

  app.post('/security/passkeys/begin', async (c) => {
    const { session, user } = await requireConfirmed(c, schemas.confirmed)
    return c.json({ options: await passkeys.creation(createPurpose(session), user) })
  })

  app.post('/security/passkeys/finish', async (c) => {
    const { session, user, proof, passkey, name } = await requireConfirmed(c, schemas.newPasskey)
    const added = await passkeys.read(createPurpose(session), passkey)
    return c.json(await security.addPasskey(user.id, proof, { ...added, name }))
  })

  app.post('/security/passkeys/rename', async (c) => {
    const { user, input } = await requireSession(c)
    await requireRate('write', user.id)
    const { id, name } = parse(schemas.rename, input)
    return c.json(await security.renamePasskey(user.id, id, name))
  })

  app.post('/security/passkeys/remove', async (c) => {
    const { user, proof, id } = await requireConfirmed(c, schemas.removal)
    return c.json((await security.removePasskey(user.id, proof, id)).security)
  })

  app.post('/security/two-step', async (c) => {
    const { session, user, proof, on } = await requireConfirmed(c, schemas.twoStep)
    return answerSwitch(c, session, await security.setTwoStep(user.id, proof, on))
  })

  app.post('/security/recovery-codes', async (c) => {
    const { user, proof } = await requireConfirmed(c, schemas.confirmed)
    return c.json(await security.renewRecoveryCodes(user.id, proof))
  })
}
