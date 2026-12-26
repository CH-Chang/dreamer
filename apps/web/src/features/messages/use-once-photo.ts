import { DomainError } from '@dreamer/core'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { prefersReducedMotion } from '../../shared/ui/motion/useReducedMotionSafe'
import { openPhoto } from './once-photo'

type View =
  | { phase: 'closed' | 'sealed' | 'loading' | 'gone' }
  | { phase: 'open' | 'leaving'; src: string }
  | { phase: 'failed'; error: unknown }

const DISSOLVE_MS = 420
const FADE_MS = 180

export function useOncePhoto(id: string, handle: string) {
  const [view, setView] = useState<View>({ phase: 'closed' })
  const viewing = useRef<AbortController | null>(null)
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined)
  const isShown = view.phase !== 'closed'

  const end = () => {
    clearTimeout(leaving.current)
    viewing.current?.abort()
    viewing.current = null
  }

  const shut = () => {
    end()
    setView({ phase: 'closed' })
  }

  const fail = (error: unknown) => {
    end()
    setView({ phase: 'failed', error })
  }

  const open = async () => {
    const controller = new AbortController()
    viewing.current = controller
    setView({ phase: 'loading' })
    try {
      setView({ phase: 'open', src: await openPhoto(id, handle, controller.signal) })
    } catch (error) {
      if (!controller.signal.aborted) fail(error)
    }
  }

  const close = () => {
    if (view.phase === 'leaving') return
    if (view.phase !== 'open') return shut()
    setView({ phase: 'leaving', src: view.src })
    leaving.current = setTimeout(shut, prefersReducedMotion() ? FADE_MS : DISSOLVE_MS)
  }

  // The closing dialog keeps what it showed last, so the photo leaves first.
  const onVisibilityChange = useEffectEvent(() => {
    if (!document.hidden) return
    flushSync(() => setView({ phase: 'gone' }))
    shut()
  })

  useEffect(() => {
    if (!isShown) return
    const listener = () => onVisibilityChange()
    document.addEventListener('visibilitychange', listener)
    return () => document.removeEventListener('visibilitychange', listener)
  }, [isShown])

  useEffect(
    () => () => {
      clearTimeout(leaving.current)
      viewing.current?.abort()
    },
    [],
  )

  return {
    view,
    isShown,
    ask: () => setView({ phase: 'sealed' }),
    open,
    close,
    onBroken: () => fail(new DomainError('invalid', '這張照片無法顯示')),
  }
}
