import type { Passkey, Security } from '../domain/entities'
import { DomainError } from '../domain/errors'
import {
  MAX_PASSKEY_NAME_LENGTH,
  MAX_PASSKEYS,
  RECOVERY_CODE_COUNT,
  type PasskeyView,
  type SecondStepMethod,
  type SecurityView,
} from '../domain/security'
import { requireString, requireText } from '../domain/validation'
import { remove, save, stored, swap, type Change, type Store, type Stored } from '../ports/store'
import { isSameText, sha256Hex } from '../signing'
import { notFound, requireUser, type Dependencies } from './context'
import { settle } from './settle'

// How a person has just shown who they are.
export type Proof = SecondStepMethod | 'google'

export interface SecurityChange {
  security: SecurityView
  // Null unless new ones were made, which is the only time they can be shown.
  recoveryCodes: string[] | null
}

export type NewPasskey = Pick<Passkey, 'id' | 'public_key' | 'counter' | 'transports' | 'backed_up' | 'name'>

export interface SavedSecurity {
  two_step: boolean
  passkeys: Pick<Passkey, 'name' | 'created_at' | 'used_at'>[]
}

interface Edit {
  two_step?: boolean
  totp_secret?: string
  passkeys?: Passkey[]
  renews?: boolean
}

const CREATION_MS = 60_000
const CODE_LENGTH = 12
const alphabet = '0123456789abcdefghjkmnpqrstvwxyz'

export const needsConfirmation = () => new DomainError('forbidden', '請先確認是你本人', 'needs_confirmation')

const createCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)), (byte) => alphabet[byte & 31])
    .join('')
    .replace(/.{4}(?=.)/g, '$&-')

const readCode = (code: string) =>
  code.toLowerCase().replace(/[^0-9a-z]/g, '').replace(/o/g, '0').replace(/[il]/g, '1')

const hashCode = (userId: string, code: string) => sha256Hex(`recovery:${userId}:${readCode(code)}`)

const requireName = (name: string) => requireString(requireText(name, '名稱').trim(), '名稱', MAX_PASSKEY_NAME_LENGTH)

const readPasskeys = (store: Store, userId: string) =>
  store.passkeys.find({ where: { user_id: userId }, orderBy: { field: 'created_at', direction: 'asc' } })

const toPasskeyView = ({ id, name, created_at, used_at }: Passkey): PasskeyView => ({ id, name, created_at, used_at })

const toView = (security: Security | null, passkeys: Passkey[]): SecurityView => ({
  twoStep: security?.two_step ?? false,
  totp: Boolean(security?.totp_secret),
  recoveryCodesLeft: security?.recovery_codes.length ?? 0,
  passkeys: passkeys.map(toPasskeyView),
})

export async function exportSecurity(store: Store, userId: string): Promise<SavedSecurity> {
  const [security, passkeys] = await Promise.all([store.securities.get(userId), readPasskeys(store, userId)])
  return {
    two_step: security?.two_step ?? false,
    passkeys: passkeys.map(({ name, created_at, used_at }) => ({ name, created_at, used_at })),
  }
}

export async function deleteSecurity(store: Store, userId: string): Promise<{ changes: Change[]; expected: Stored[] }> {
  const security = await store.securities.get(userId)
  const passkeys = await store.passkeys.keys({ where: { user_id: userId } })
  return {
    changes: [remove('securities', userId), ...passkeys.map((key) => remove('passkeys', key))],
    expected: security ? stored('securities', [security]) : [],
  }
}

export type SecurityUsecases = ReturnType<typeof createSecurity>

export function createSecurity({ store, counters, now }: Pick<Dependencies, 'store' | 'counters' | 'now'>) {
  // Two changes within one millisecond must still differ.
  const next = ({ updated_at }: Security) =>
    new Date(Math.max(now().getTime(), updated_at ? Date.parse(updated_at) + 1 : 0)).toISOString()

  // Every change replaces this row, so of two at once only one succeeds. Null while another request creates it.
  const open = async (userId: string): Promise<Security | null> => {
    const found = await store.securities.get(userId)
    if (found) return found
    const lock = `security:${userId}`
    if (!(await counters.take({ id: lock, limit: 1, expiresAt: now().getTime() + CREATION_MS }))) return null
    try {
      const user = await requireUser(store, userId)
      const security = await store.securities.get(userId)
      if (security) return security
      const created: Security = { id: userId, two_step: false, totp_secret: '', recovery_codes: [], updated_at: '' }
      // Fails when the account is deleted meanwhile.
      return (await store.replace([swap('users', user, user)], [save('securities', created)])) ? created : null
    } finally {
      await counters.giveBack(lock)
    }
  }

  const requireProof = ({ two_step }: Pick<Security, 'two_step'>, proof: Proof) => {
    if (two_step && proof === 'google') throw needsConfirmation()
  }

  const change = (
    userId: string,
    proof: Proof,
    edit: (security: Security, passkeys: Passkey[]) => Edit | Promise<Edit>,
  ): Promise<SecurityChange> =>
    settle(async () => {
      const security = await open(userId)
      if (!security) return undefined
      requireProof(security, proof)
      const before = await readPasskeys(store, userId)
      const { renews = false, passkeys = before, ...fields } = await edit(security, before)
      const after: Security = { ...security, ...fields, updated_at: next(security) }
      if (!after.totp_secret && !passkeys.length) after.two_step = false
      const recoveryCodes =
        after.two_step && (renews || !security.two_step) ? Array.from({ length: RECOVERY_CODE_COUNT }, createCode) : null
      if (recoveryCodes) after.recovery_codes = await Promise.all(recoveryCodes.map((code) => hashCode(userId, code)))
      if (!after.two_step) after.recovery_codes = []
      const changes = [
        ...passkeys.filter((passkey) => !before.includes(passkey)).map((passkey) => save('passkeys', passkey)),
        ...before.filter((passkey) => !passkeys.includes(passkey)).map(({ id }) => remove('passkeys', id)),
      ]
      const isSaved = await store.replace([swap('securities', security, after)], changes)
      return isSaved ? { security: toView(after, passkeys), recoveryCodes } : undefined
    })

  const readView = async (userId: string): Promise<SecurityView> => {
    const [security, passkeys] = await Promise.all([store.securities.get(userId), readPasskeys(store, userId)])
    return toView(security, passkeys)
  }

  return {
    read: readView,

    async isOn(userId: string): Promise<boolean> {
      return (await store.securities.get(userId))?.two_step ?? false
    },

    // Null while one step is enough. An empty list lets nobody in.
    methods: (userId: string): Promise<SecondStepMethod[] | null> =>
      settle(async () => {
        const security = await store.securities.get(userId)
        if (!security?.two_step) return null
        const passkeys = await store.passkeys.count({ where: { user_id: userId } })
        // Every change of a method writes this row, so both reads belong together while it is the same.
        if ((await store.securities.get(userId))?.updated_at !== security.updated_at) return undefined
        return [
          ...(passkeys ? (['passkey'] as const) : []),
          ...(security.totp_secret ? (['totp'] as const) : []),
          ...(security.recovery_codes.length ? (['recovery'] as const) : []),
        ]
      }),

    async requireProof(userId: string, proof: Proof): Promise<void> {
      requireProof((await store.securities.get(userId)) ?? { two_step: false }, proof)
    },

    totpSecret: async (userId: string): Promise<string> => (await store.securities.get(userId))?.totp_secret ?? '',

    setTotp: (userId: string, proof: Proof, totp_secret: string) =>
      change(userId, proof, () => ({ totp_secret, two_step: true })),

    removeTotp: (userId: string, proof: Proof) => change(userId, proof, () => ({ totp_secret: '' })),

    setTwoStep: (userId: string, proof: Proof, two_step: boolean) =>
      change(userId, proof, ({ totp_secret }, passkeys) => {
        if (two_step && !totp_secret && !passkeys.length) {
          throw new DomainError('conflict', '請先設定驗證器 App 或通行密鑰', 'needs_method')
        }
        return { two_step }
      }),

    renewRecoveryCodes: (userId: string, proof: Proof) =>
      change(userId, proof, ({ two_step }) => {
        if (!two_step) throw new DomainError('conflict', '請先開啟兩步驟驗證', 'two_step_off')
        return { renews: true }
      }),

    // Resolves to false for a code that is wrong or was used before.
    spendRecoveryCode: (userId: string, code: string): Promise<boolean> =>
      settle(async () => {
        const security = await store.securities.get(userId)
        if (!security?.two_step) return false
        const hash = await hashCode(userId, code)
        const recovery_codes = security.recovery_codes.filter((saved) => !isSameText(saved, hash))
        if (recovery_codes.length === security.recovery_codes.length) return false
        const after = { ...security, recovery_codes, updated_at: next(security) }
        return (await store.replace([swap('securities', security, after)])) || undefined
      }),

    listPasskeys: (userId: string): Promise<Passkey[]> => readPasskeys(store, userId),
    findPasskey: (id: string): Promise<Passkey | null> => store.passkeys.get(id),

    addPasskey: (userId: string, proof: Proof, passkey: NewPasskey) =>
      change(userId, proof, async (_, passkeys) => {
        if (passkeys.length >= MAX_PASSKEYS) {
          throw new DomainError('conflict', `最多只能有 ${MAX_PASSKEYS} 把通行密鑰`, 'too_many_passkeys')
        }
        if (await store.passkeys.get(passkey.id)) {
          throw new DomainError('conflict', '這把通行密鑰已經加入過了', 'passkey_exists')
        }
        const added: Passkey = {
          ...passkey,
          name: requireName(passkey.name),
          user_id: userId,
          created_at: now().toISOString(),
          used_at: '',
        }
        return { passkeys: [...passkeys, added] }
      }),

    async renamePasskey(userId: string, id: string, name: string): Promise<SecurityView> {
      const value = requireName(name)
      await settle(async () => {
        const passkey = await store.passkeys.get(id)
        if (passkey?.user_id !== userId) throw notFound('通行密鑰')
        return (await store.replace([swap('passkeys', passkey, { ...passkey, name: value })])) || undefined
      })
      return readView(userId)
    },

    removePasskey: (userId: string, proof: Proof, id: string) =>
      change(userId, proof, (_, passkeys) => {
        const left = passkeys.filter((passkey) => passkey.id !== id)
        if (left.length === passkeys.length) throw notFound('通行密鑰')
        return { passkeys: left }
      }),

    // Resolves to false when the passkey is gone, or when its counter shows that a copy of it exists.
    spendPasskey: (used: Passkey, counter: number, backed_up: boolean): Promise<boolean> =>
      settle(async () => {
        const passkey = await store.passkeys.get(used.id)
        if (passkey?.user_id !== used.user_id || passkey.public_key !== used.public_key) return false
        if (counter && passkey.counter && counter <= passkey.counter) return false
        const after = {
          ...passkey,
          counter: Math.max(counter, passkey.counter),
          backed_up,
          used_at: now().toISOString(),
        }
        return (await store.replace([swap('passkeys', passkey, after)])) || undefined
      }),

    // Removes what another request added while the account was being deleted.
    async forget(userId: string): Promise<void> {
      await store.commit([remove('securities', userId)])
      const passkeys = await store.passkeys.keys({ where: { user_id: userId } })
      await store.commit(passkeys.map((key) => remove('passkeys', key)))
    },
  }
}
