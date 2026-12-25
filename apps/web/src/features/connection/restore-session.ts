import { restoreServerSession } from '../../app/server-gateway'
import { useConnection } from '../../stores/connection'

export async function restoreSession() {
  if (useConnection.getState().mode !== 'drive') return restoreServerSession()
  const { restoreDriveSession } = await import('../../app/drive-session')
  return restoreDriveSession()
}
