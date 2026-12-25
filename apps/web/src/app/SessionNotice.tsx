import { useState } from 'react'
import { AnimatePresence, motion as m } from 'framer-motion'
import { Icon } from '../shared/motifs'
import { IconButton } from '../shared/ui/motion'
import { useSession } from '../stores/session'

export function SessionNotice() {
  const sessionExpired = useSession((state) => state.expired)
  const [dismissed, setDismissed] = useState(false)
  const [lastExpired, setLastExpired] = useState(sessionExpired)

  if (sessionExpired !== lastExpired) {
    setLastExpired(sessionExpired)
    setDismissed(false)
  }

  return (
    <div role="status" className="safe-x safe-b pointer-events-none fixed inset-x-0 bottom-(--dock) z-40 flex justify-center">
      <AnimatePresence>
        {sessionExpired && !dismissed && (
          <m.div
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="menu pointer-events-auto flex items-center gap-3 py-1 pl-5"
          >
            登入已過期，請重新登入
            <IconButton label="關閉通知" onClick={() => setDismissed(true)}>
              <Icon name="close" />
            </IconButton>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}
