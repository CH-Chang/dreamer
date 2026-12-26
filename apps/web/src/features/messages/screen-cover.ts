import { isNative } from '../../platform/native'

let work: Promise<void> = Promise.resolve()

const inTurn = (step: () => Promise<void>) => {
  const next = work.then(step)
  work = next.catch(() => undefined)
  return next
}

// Android may still show the last frame among the recent apps, so the cover stays until the page is back.
const whenVisible = () =>
  new Promise<void>((resolve) => {
    const check = () => {
      if (document.hidden) return
      document.removeEventListener('visibilitychange', check)
      resolve()
    }
    document.addEventListener('visibilitychange', check)
    check()
  })

export async function coverScreen() {
  if (!isNative) return
  await inTurn(async () => (await import('../../platform/native/screenshots-plugin')).Screenshots.cover())
}

export function uncoverScreen() {
  if (!isNative) return
  void inTurn(async () => {
    await whenVisible()
    await (await import('../../platform/native/screenshots-plugin')).Screenshots.uncover()
  }).catch(() => undefined)
}
