import { flushSync } from 'react-dom'
import { onAccountChange, useSession } from '../../stores/session'
import { topLayer } from './back-layers'

interface BackActions {
  openHome: (path: string) => void
  askToLeave: () => void
}

const mainTabs = ['/calendar', '/explore', '/feed', '/messages', '/search', '/me']

// React Router numbers its history entries here.
const historyIndex = (): number => history.state?.idx ?? 0

// A feed opened from a gallery belongs to that gallery.
const isOnTab = () => mainTabs.includes(location.pathname) && !history.state?.usr?.opened

let firstEntry = 0

onAccountChange(() => {
  firstEntry = historyIndex()
})

// Each press settles before the next one, so a fast double press never acts on a layer that is already closed.
export function goBack({ openHome, askToLeave }: BackActions) {
  if (document.fullscreenElement) return void document.exitFullscreen()
  const layer = topLayer()
  if (layer) return flushSync(layer.close)
  const home = useSession.getState().user ? '/calendar' : '/'
  if (location.pathname === home) return flushSync(askToLeave)
  if (!isOnTab() && historyIndex() > firstEntry) return history.back()
  openHome(home)
}

export function previewBack(progress: number) {
  const surface = topLayer()?.surface?.current
  if (surface) surface.style.scale = progress ? String(1 - progress * 0.08) : ''
}
