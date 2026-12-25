import { isNative } from '../platform/native'
import { useConnection } from '../stores/connection'
import { clearDrafts } from '../stores/drafts'
import { useSession, viewerId } from '../stores/session'
import { endServerSession, serverGateway } from './server-gateway'

export async function signOut({ keepDrafts = false } = {}) {
  const id = viewerId()
  const isDrive = useConnection.getState().mode === 'drive'
  useSession.getState().close()
  if (id && !keepDrafts) clearDrafts(id)
  window.google?.accounts.id.disableAutoSelect()
  if (isDrive) {
    useConnection.setState({ driveOpened: false, driveProblem: null })
    useSession.setState({ gateway: serverGateway })
  }
  await Promise.allSettled([
    !isDrive && endServerSession(),
    isNative && import('../platform/native/google').then(({ signOutOfGoogle }) => signOutOfGoogle()),
  ])
}

export async function changeConnection() {
  await signOut({ keepDrafts: true })
  useConnection.getState().disconnect()
}
