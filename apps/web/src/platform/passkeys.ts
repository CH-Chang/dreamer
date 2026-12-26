import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/browser'
import { NoticeError } from '../shared/errors'
import { isNative } from './native'
import { isStandalone } from './runtime'

export type PasskeyCreation = PublicKeyCredentialCreationOptionsJSON
export type PasskeyRequest = PublicKeyCredentialRequestOptionsJSON
export type CreatedPasskey = RegistrationResponseJSON
export type PasskeyAnswer = AuthenticationResponseJSON

const plugin = () => import('./native/passkeys-plugin')

async function detect() {
  if (isNative) return (await (await plugin()).Passkeys.isAvailable()).available
  if (typeof PublicKeyCredential !== 'function') return false
  if (!isStandalone) return true
  // A page on another host needs a browser that asks the server which hosts may use its passkeys.
  return (await PublicKeyCredential.getClientCapabilities?.())?.relatedOrigins === true
}

let detected: Promise<boolean> | undefined

export const passkeysAvailable = () => (detected ??= detect().catch(() => false))

interface PromptError {
  name?: string
  code?: string
}

const isCancelled = ({ name, code }: PromptError) =>
  code === 'CANCELLED' || name === 'NotAllowedError' || name === 'AbortError'

function messageFor({ name, code }: PromptError) {
  if (code === 'NOT_FOUND') return '這台裝置上找不到夢貘的通行密鑰'
  if (name === 'InvalidStateError' || code?.endsWith('TYPE_INVALID_STATE_ERROR')) return '這台裝置已經有這個帳號的通行密鑰'
  return '通行密鑰沒有回應，請再試一次'
}

// Resolves with null when the person closes the prompt.
async function prompt<T>(ask: () => Promise<T>): Promise<T | null> {
  try {
    return await ask()
  } catch (error) {
    if (isCancelled(error as PromptError)) return null
    throw new NoticeError(messageFor(error as PromptError), { cause: error })
  }
}

export const createPasskey = (options: PasskeyCreation) =>
  prompt(async () =>
    isNative
      ? (await (await plugin()).Passkeys.create({ options })).passkey
      : (await import('@simplewebauthn/browser')).startRegistration({ optionsJSON: options }),
  )

export const getPasskey = (options: PasskeyRequest) =>
  prompt(async () =>
    isNative
      ? (await (await plugin()).Passkeys.get({ options })).passkey
      : (await import('@simplewebauthn/browser')).startAuthentication({ optionsJSON: options }),
  )
