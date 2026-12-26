import './index.css'
import { createRoot } from 'react-dom/client'
import { Root } from './app/Root'
import { serverGateway } from './app/server-gateway'
import { tryStorage } from './shared/storage'
import { answerTouch } from './shared/ui/motion/touch'
import { useSession } from './stores/session'

// The fonts load as a print style, so they never hold back the first paint.
document.querySelector<HTMLLinkElement>('link[media="print"]')!.media = 'all'

let isLeaving = false
window.addEventListener('beforeunload', () => {
  isLeaving = true
})

// After a release, an open page still asks for scripts that are gone. Drafts survive the reload.
// Leaving a page also stops its scripts, and a reload would then cancel the way out.
window.addEventListener('vite:preloadError', (event) => {
  const last = Number(sessionStorage.getItem('dreamer_reloaded_at'))
  if (isLeaving || Date.now() - last < 60_000) return
  event.preventDefault()
  sessionStorage.setItem('dreamer_reloaded_at', String(Date.now()))
  location.reload()
})

// Earlier versions kept a Google access token here.
tryStorage(() => localStorage.removeItem('dreamer_auth'))
useSession.setState({ gateway: serverGateway })
answerTouch()

createRoot(document.getElementById('root')!).render(<Root />)
