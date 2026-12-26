import { Suspense, useEffect, useRef } from 'react'
import { useLocation, useNavigationType, useOutlet } from 'react-router-dom'
import { PageTransition } from '../shared/ui/motion'
import { ErrorBoundary } from './ErrorBoundary'
import { Navigation } from './Navigation'
import { PageLoading } from './PageLoading'

export function MainLayout() {
  const { pathname } = useLocation()
  const isMessages = /^\/messages(\/|$)/.test(pathname)
  const fullBleed = pathname === '/feed' || isMessages
  const navigationType = useNavigationType()
  const outlet = useOutlet()
  const mainRef = useRef<HTMLElement>(null)
  const shownPath = useRef(pathname)

  useEffect(() => {
    if (shownPath.current === pathname) return
    shownPath.current = pathname
    // A gallery that was returned to has already put the focus back on its tile.
    if (!mainRef.current?.contains(document.activeElement)) mainRef.current?.focus({ preventScroll: true })
    if (navigationType !== 'POP') window.scrollTo(0, 0)
  }, [pathname, navigationType])

  return (
    <>
      <a href="#main" className="skip-link">
        跳到主要內容
      </a>
      <Navigation />
      <main
        ref={mainRef}
        id="main"
        tabIndex={-1}
        className={fullBleed ? 'app-main' : 'app-main page-frame safe-x pad-dock'}
      >
        <ErrorBoundary resetKey={pathname}>
          <PageTransition key={isMessages ? '/messages' : pathname} travel={!fullBleed}>
            <Suspense fallback={<PageLoading />}>{outlet}</Suspense>
          </PageTransition>
        </ErrorBoundary>
      </main>
    </>
  )
}
