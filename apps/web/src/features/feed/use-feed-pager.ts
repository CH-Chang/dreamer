import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../../shared/ui/motion/useReducedMotionSafe'
import { createWheelTurns } from './wheel-turns'

interface Pager {
  ids: string[]
  startId: string | null
  paused: boolean
  onShow: (id: string) => void
}

type Step = 1 | -1

const LINE_HEIGHT = 40

const steps: Record<string, Step> = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }

export function useFeedPager({ ids, startId, paused, onShow }: Pager) {
  const [container, setContainer] = useState<HTMLElement | null>(null)
  const [index, setIndex] = useState(0)
  const placed = useRef(false)
  const shownId = useRef('')

  useLayoutEffect(() => {
    if (!container || placed.current || !ids.length) return
    placed.current = true
    const start = Math.max(0, ids.indexOf(startId ?? ''))
    container.scrollTop = start * container.clientHeight
    shownId.current = ids[start]
    setIndex(start)
  }, [container, ids, startId])

  // A dream that leaves the list must not move the one on screen.
  useLayoutEffect(() => {
    if (!container || !placed.current || !ids.length) return
    const kept = ids.indexOf(shownId.current)
    const position = kept === -1 ? Math.min(index, ids.length - 1) : kept
    shownId.current = ids[position]
    if (position === index) return
    container.scrollTop = position * container.clientHeight
    setIndex(position)
  }, [container, ids, index])

  const show = (next: number) => {
    if (next === index || !ids[next]) return
    const slides = container!.children
    if (slides[index]?.contains(document.activeElement)) {
      (slides[next] as HTMLElement).focus({ preventScroll: true })
    }
    shownId.current = ids[next]
    setIndex(next)
    onShow(ids[next])
  }

  const move = (step: Step) => {
    if (container && ids[index + step]) {
      container.scrollTo({
        top: (index + step) * container.clientHeight,
        behavior: prefersReducedMotion() ? 'instant' : 'smooth',
      })
    }
  }

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const step = steps[event.key]
    if (!step || paused) return
    event.preventDefault()
    move(step)
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const onTurn = useEffectEvent((step: Step) => {
    if (!paused) move(step)
  })

  useEffect(() => {
    if (!container) return
    const turn = createWheelTurns()
    const listener = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
      event.preventDefault()
      const step = turn(event.deltaY * (event.deltaMode ? LINE_HEIGHT : 1), event.timeStamp)
      if (step) onTurn(step)
    }
    container.addEventListener('wheel', listener, { passive: false })
    return () => container.removeEventListener('wheel', listener)
  }, [container])

  return {
    index,
    move,
    containerRef: setContainer,
    onScroll: () => container && show(Math.round(container.scrollTop / container.clientHeight)),
  }
}
