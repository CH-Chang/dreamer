import { listMediaFolders } from '../../app/drive-folder'
import { authorize, driveScope } from '../../app/google-access'
import { setResource, useResource } from '../../shared/resource'
import { useAction } from '../../shared/use-action'
import { useStoragePlace } from '../../stores/storage-place'

const KEY = 'media-folders'

export const refreshFolders = async () => setResource(KEY, await listMediaFolders())

export function useFolders() {
  const isGranted = useStoragePlace((state) => state.isGranted)
  return useResource(isGranted ? KEY : null, listMediaFolders)
}

export const useFolderAction = () =>
  useAction(async (change: () => Promise<unknown>) => {
    await authorize(driveScope)
    await change()
    await refreshFolders()
    return true
  })
