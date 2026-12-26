import type { Counters, Proof, SecondStepMethod, SecurityUsecases, Slot } from '@dreamer/core'
import { needsConfirmation, quotaPeriods } from '@dreamer/core'
import type { AuthenticationResponseJSON } from '@simplewebauthn/server'
import { createTokens, type Session } from './auth'
import { ApiError } from './errors'
import type { createPasskeys } from './passkeys'
import { createSealer } from './sealing'
import { createTotpSecret, findTotpStep, STEP_MS } from './totp'

const lifetime = 10 * 60_000
const TICKET_TRIES = 5
const FAILED_CODES = 10
const FAILED_CODES_MS = 15 * 60_000
const FAILED_CODES_A_DAY = 30

export interface Answer {
  method: SecondStepMethod
  code?: string
  passkey?: AuthenticationResponseJSON
}

interface Options {
  secret: string
  counters: Counters
  security: SecurityUsecases
  passkeys: ReturnType<typeof createPasskeys>
  generationOf: (userId: string) => Promise<number>
  now: () => Date
}

const wrongCode = () => new ApiError(401, '驗證碼不正確', { reason: 'wrong_code' })
const ticketExpired = () => new ApiError(401, '登入已逾時，請重新登入', { reason: 'ticket_expired' })

export const secondPurpose = (ticketId: string) => `second:${ticketId}`
export const confirmPurpose = ({ id }: Session) => `confirm:${id}`
export const createPurpose = ({ id }: Session) => `create:${id}`

export function createSecondStep({ secret, counters, security, passkeys, generationOf, now }: Options) {
  const tickets = createTokens(secret, 'dreamer-second-step', lifetime, now)
  const confirmations = createTokens(secret, 'dreamer-confirmation', lifetime, now)
  const sealer = createSealer(secret, 'totp')

  const storedContext = (userId: string) => `stored:${userId}`
  const pendingContext = ({ id, userId }: Session, expiresAt: string) => `pending:${userId}:${id}:${expiresAt}`

  async function spendTotp(userId: string, totpSecret: string, code: string): Promise<boolean> {
    const step = await findTotpStep(totpSecret, code, now())
    if (step === undefined) return false
    return counters.take({ id: `totp:${userId}:${step}`, limit: 1, expiresAt: (step + 2) * STEP_MS })
  }

  async function spendStoredTotp(userId: string, code: string): Promise<boolean> {
    const totpSecret = await sealer.open(await security.totpSecret(userId), storedContext(userId))
    return totpSecret !== null && spendTotp(userId, totpSecret, code)
  }

  async function takeTry(...slots: Slot[]) {
    if (!(await counters.take(...slots))) {
      throw new ApiError(429, '試了太多次，請晚一點再試', { reason: 'too_many_tries' })
    }
  }

  // Only six digits can be guessed, so the other ways still work for the owner while someone else is guessing.
  async function prove(userId: string, { method, code = '', passkey }: Answer, purpose: string, tries: Slot[] = []) {
    if (method !== 'totp') {
      if (method === 'passkey' && !passkey) throw new ApiError(400, '輸入資料格式不正確')
      if (tries.length) await takeTry(...tries)
      if (passkey && method === 'passkey') await passkeys.verify(purpose, passkey, userId)
      else if (!(await security.spendRecoveryCode(userId, code))) throw wrongCode()
      return
    }
    const window = Math.floor(now().getTime() / FAILED_CODES_MS)
    const { day } = quotaPeriods(now())
    const failed = [
      { id: `codes:${userId}:${window}`, limit: FAILED_CODES, expiresAt: (window + 1) * FAILED_CODES_MS },
      { id: `codes:${userId}:${day.name}`, limit: FAILED_CODES_A_DAY, expiresAt: day.endsAt },
    ]
    await takeTry(...tries, ...failed)
    if (!(await spendStoredTotp(userId, code))) throw wrongCode()
    await counters.giveBack(...failed.map(({ id }) => id))
  }

  const usedId = (ticketId: string) => `second-step:${ticketId}`

  async function readTicket(ticket: string) {
    const claims = await tickets.read(ticket)
    if (!claims) throw ticketExpired()
    const { jti, sub, generation } = claims
    const methods = await security.methods(sub)
    const isUsed = (await counters.read(usedId(jti))).get(usedId(jti))
    if (!methods?.length || isUsed || generation !== (await generationOf(sub))) throw ticketExpired()
    return { id: jti, userId: sub, methods, expiresAt: claims.exp * 1000 }
  }

  return {
    readTicket,

    // Null while one step is enough.
    async ask(userId: string) {
      const methods = await security.methods(userId)
      if (!methods) return null
      return { ticket: await tickets.issue(userId, { generation: await generationOf(userId) }), methods }
    },

    async finish(ticket: string, answer: Answer): Promise<string> {
      const { id, userId, methods, expiresAt } = await readTicket(ticket)
      if (!methods.includes(answer.method)) throw new ApiError(403, '請改用其他方式確認', { reason: 'method_refused' })
      await prove(userId, answer, secondPurpose(id), [{ id: `tries:${id}`, limit: TICKET_TRIES, expiresAt }])
      if (!(await counters.take({ id: usedId(id), limit: 1, expiresAt }))) throw ticketExpired()
      return userId
    },

    prove,

    confirm: ({ id, userId }: Session, method: Proof) => confirmations.issue(userId, { session: id, method }),

    // Resolves to how this person confirmed in this session during the last minutes.
    async requireConfirmation({ id, userId }: Session, confirmation: string): Promise<Proof> {
      const claims = await confirmations.read(confirmation)
      if (claims?.sub !== userId || claims.session !== id) throw needsConfirmation()
      const proof = claims.method as Proof
      await security.requireProof(userId, proof)
      return proof
    },

    async beginTotp(session: Session) {
      const totpSecret = createTotpSecret()
      const expiresAt = String(now().getTime() + lifetime)
      const sealed = await sealer.seal(totpSecret, pendingContext(session, expiresAt))
      return { secret: totpSecret, pending: `${expiresAt}.${sealed}` }
    },

    // Resolves to the secret as it may be stored, once a code shows that the app has it.
    async finishTotp(session: Session, pending: string, code: string): Promise<string> {
      const [expiresAt] = pending.split('.', 1)
      const totpSecret = await sealer.open(pending.slice(expiresAt.length + 1), pendingContext(session, expiresAt))
      if (totpSecret === null || Number(expiresAt) < now().getTime()) throw needsConfirmation()
      if (!(await spendTotp(session.userId, totpSecret, code))) throw wrongCode()
      return sealer.seal(totpSecret, storedContext(session.userId))
    },
  }
}
