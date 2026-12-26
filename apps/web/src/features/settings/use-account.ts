import { normalizeHandle } from '@dreamer/core'
import { useState } from 'react'
import { endAllSessions } from '../../app/server-gateway'
import { signOut } from '../../app/sign-out'
import { isNative } from '../../platform/native'
import { today } from '../../shared/dates'
import { useResource } from '../../shared/resource'
import { saveFile } from '../../shared/save-file'
import { hasReason } from '../../shared/errors'
import { useAction } from '../../shared/use-action'
import { gateway } from '../../stores/session'
import { withConfirmation } from '../security/security-store'

export const useIdentities = () => useResource('identities', () => gateway().users.listIdentities())

export const useDataDownload = () =>
  useAction(async () => {
    const data = JSON.stringify(await gateway().users.exportData(), null, 2)
    const name = `夢貘-${today()}.json`
    if (isNative) await import('../../platform/native/share').then(({ shareFile }) => shareFile(name, data))
    else saveFile(new File([data], name, { type: 'application/json' }))
  })

export const useSignOutEverywhere = () =>
  useAction(async () => {
    await endAllSessions()
    await signOut()
  })

// The server asks for a confirmation only while two steps are on.
async function deleteAccount(handle: string) {
  const { users } = gateway()
  try {
    await users.deleteAccount(handle)
  } catch (error) {
    if (!hasReason(error, 'needs_confirmation')) throw error
    return withConfirmation(async (confirmation) => {
      await users.deleteAccount(handle, confirmation)
      return true
    })
  }
  return true
}

export function useAccountDeletion(handle: string) {
  const [typed, setTyped] = useState('')
  const { run, busy, error } = useAction(async () => {
    if (await deleteAccount(handle)) await signOut()
  })

  return { typed, setTyped, isConfirmed: normalizeHandle(typed) === handle, deleteAccount: run, busy, error }
}
