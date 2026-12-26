import { deleteMedia } from '../../app/drive-files'
import { driveScope, findToken } from '../../app/google-access'
import { gateway, onAccountChange } from '../../stores/session'
import { useStoragePlace } from '../../stores/storage-place'

// The receiver may load an opened photo for a minute.
const LOADING_MS = 65_000

let cleaning: Promise<void> = Promise.resolve()
let isWaiting = false
let later: ReturnType<typeof setTimeout> | undefined
let isWantedAgain = false

// What the server still lists after this belongs to another Google account and waits for new access.
const reported = new Set<string>()
onAccountChange(() => reported.clear())

async function clean() {
  isWaiting = false
  if (!findToken(driveScope)) return
  const { messages } = gateway()
  const photos = (await messages.spentPhotos()).filter(({ id }) => !reported.has(id))
  const removed = await Promise.all(photos.map(async ({ id, url }) => ((await deleteMedia(url)) ? [id] : [])))
  const ids = removed.flat()
  if (!ids.length) return
  await messages.forgetPhotos(ids)
  ids.forEach((id) => reported.add(id))
}

export function cleanPhotos(): Promise<void> {
  if (!isWaiting) {
    isWaiting = true
    cleaning = cleaning.then(clean).catch(() => undefined)
  }
  return cleaning
}

export function cleanPhotosLater() {
  if (later) {
    isWantedAgain = true
    return
  }
  later = setTimeout(() => {
    later = undefined
    void cleanPhotos()
    if (!isWantedAgain) return
    isWantedAgain = false
    cleanPhotosLater()
  }, LOADING_MS)
}

export function watchSpentPhotos(): () => void {
  void cleanPhotos()
  const unsubscribe = useStoragePlace.subscribe(({ isGranted }, previous) => {
    if (!isGranted || previous.isGranted) return
    reported.clear()
    void cleanPhotos()
  })
  return () => {
    unsubscribe()
    clearTimeout(later)
    later = undefined
    isWantedAgain = false
  }
}
