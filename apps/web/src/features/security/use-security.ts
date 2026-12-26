import type { SecurityView } from '@dreamer/core'
import { useEffect, useState } from 'react'
import { callServer, type SecondStepAnswer } from '../../app/server-gateway'
import { createPasskey, passkeysAvailable, type PasskeyCreation, type PasskeyRequest } from '../../platform/passkeys'
import { refreshResources, setResource, useResource } from '../../shared/resource'
import { viewerId } from '../../stores/session'
import type { SignInIdentity } from '../auth/sign-in-providers'
import { deviceName } from './device-name'
import { expectCodes, showCodes, withConfirmation } from './security-store'

const KEY = 'security'

export interface TotpSetup {
  secret: string
  uri: string
  pending: string
}

interface Changed {
  security: SecurityView
  recoveryCodes: string[] | null
}

export const useSecurity = () => useResource(KEY, () => callServer<SecurityView>('security/read', {}))

let known = false

export function usePasskeysAvailable() {
  const [available, setAvailable] = useState(known)
  useEffect(() => {
    void passkeysAvailable().then((answer) => {
      known = answer
      setAvailable(answer)
    })
  }, [])
  return available
}

// After an error the page may no longer show what the server has.
async function ask<T>(path: string, input: object): Promise<T> {
  try {
    return await callServer<T>(`security/${path}`, input)
  } catch (error) {
    refreshResources(KEY)
    throw error
  }
}

const call = <T>(path: string, input: object) =>
  withConfirmation((confirmation) => ask<T>(path, { ...input, confirmation }))

const callForCodes = (path: string, input: object) =>
  withConfirmation((confirmation) => expectCodes(() => ask<Changed>(path, { ...input, confirmation })))

// An answer that arrives after the account changed belongs to somebody else.
async function change(start: () => Promise<Changed | undefined>) {
  const id = viewerId()
  const changed = await start()
  if (!changed || viewerId() !== id) return false
  setResource(KEY, changed.security)
  showCodes(changed.recoveryCodes)
  return true
}

const viewOnly = async (asked: Promise<SecurityView | undefined>): Promise<Changed | undefined> => {
  const security = await asked
  return security && { security, recoveryCodes: null }
}

export async function confirmIdentity(answer: SecondStepAnswer | ({ method: 'google' } & SignInIdentity)) {
  const { confirmation } = await ask<{ confirmation: string }>('confirm', answer)
  if (answer.method === 'recovery') refreshResources(KEY)
  return confirmation
}

export const fetchConfirmationRequest = async () =>
  (await callServer<{ options: PasskeyRequest }>('passkeys/challenge', {})).options

export const beginTotp = () => call<TotpSetup>('totp/begin', {})

export const finishTotp = (pending: string, code: string) =>
  change(() => callForCodes('totp/finish', { pending, code }))

export const removeTotp = () => change(() => viewOnly(call('totp/remove', {})))

export async function addPasskey() {
  const begun = await call<{ options: PasskeyCreation }>('passkeys/begin', {})
  const passkey = begun && (await createPasskey(begun.options))
  return passkey ? change(() => call('passkeys/finish', { passkey, name: deviceName() })) : false
}

export const renamePasskey = (id: string, name: string) =>
  change(() => viewOnly(ask('passkeys/rename', { id, name })))

export const removePasskey = (id: string) => change(() => viewOnly(call('passkeys/remove', { id })))

export const switchTwoStep = (on: boolean) =>
  change(() => (on ? callForCodes('two-step', { on }) : call('two-step', { on })))

export const renewCodes = () => change(() => callForCodes('recovery-codes', {}))
