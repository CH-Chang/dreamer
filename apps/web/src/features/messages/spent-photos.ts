import { deleteMedia } from '../../app/drive-files'
import { driveScope, findToken } from '../../app/google-access'
import { gateway } from '../../stores/session'
import { useStoragePlace } from '../../stores/storage-place'

// The receiver may load an opened photo for a minute.
const LOADING_MS = 65_000

let cleaning: Promise<void> = Promise.resolve()
let isWaiting = false
let later: ReturnType<typeof setTimeout> | undefined

async function clean() {
  isWaiting = false
  if (!findToken(driveScope)) return
  const { messages } = gateway()
  const photos = await messages.spentPhotos()
  const removed = await Promise.all(photos.map(async ({ id, url }) => ((await deleteMedia(url)) ? [id] : [])))
  const ids = removed.flat()
  if (ids.length) await messages.forgetPhotos(ids)
}

export function cleanPhotos(): Promise<void> {
  if (!isWaiting) {
    isWaiting = true
    cleaning = cleaning.then(clean).catch(() => undefined)
  }
  return cleaning
}

export function cleanPhotosLater() {
  clearTimeout(later)
  later = setTimeout(cleanPhotos, LOADING_MS)
}

export function watchSpentPhotos(): () => void {
  void cleanPhotos()
  const unsubscribe = useStoragePlace.subscribe(({ isGranted }, previous) => {
    if (isGranted && !previous.isGranted) void cleanPhotos()
  })
  return () => {
    unsubscribe()
    clearTimeout(later)
  }
}
