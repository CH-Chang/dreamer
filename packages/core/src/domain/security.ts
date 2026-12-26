export const RECOVERY_CODE_COUNT = 10
export const MAX_PASSKEYS = 10
export const MAX_PASSKEY_NAME_LENGTH = 40

export type SecondStepMethod = 'totp' | 'passkey' | 'recovery'

export interface PasskeyView {
  id: string
  name: string
  created_at: string
  used_at: string
}

export interface SecurityView {
  twoStep: boolean
  totp: boolean
  recoveryCodesLeft: number
  passkeys: PasskeyView[]
}

export interface SecondStepRequest {
  ticket: string
  methods: SecondStepMethod[]
}
