import { useEffect, useState } from 'react'
import { prefersReducedMotion } from '../../shared/ui/motion/useReducedMotionSafe'

const STAGGER_MS = 45

export const tileElementId = (dreamId: string) => `tile-${dreamId}`

const nearListeners = new WeakMap<Element, (isNear: boolean) => void>()
const onScreen = new Set<Element>()

const nearby = new IntersectionObserver(
  (entries) => entries.forEach(({ target, isIntersecting }) => nearListeners.get(target)?.(isIntersecting)),
  { rootMargin: '100% 0px' },
)

const visible = new IntersectionObserver(
  (entries) => {
    let rising = 0
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) {
        onScreen.delete(target)
        continue
      }
      onScreen.add(target)
      const { dataset, style } = target as HTMLElement
      if (dataset.up !== undefined) continue
      style.setProperty('--wait', `${rising++ * STAGGER_MS}ms`)
      dataset.up = ''
    }
  },
  { rootMargin: '0px 0px -6% 0px' },
)

export function useTileSight(startsNear: () => boolean) {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const [isNear, setNear] = useState(startsNear)

  useEffect(() => {
    if (!element) return
    nearListeners.set(element, setNear)
    nearby.observe(element)
    visible.observe(element)
    return () => {
      nearby.unobserve(element)
      visible.unobserve(element)
      onScreen.delete(element)
    }
  }, [element])

  return { ref: setElement, isNear }
}

// Now and then the light passes over one of the tiles on screen.
export function useGlints() {
  useEffect(() => {
    if (prefersReducedMotion()) return
    let timer: ReturnType<typeof setTimeout>
    const wander = () => {
      timer = setTimeout(
        () => {
          const tile = [...onScreen][Math.floor(Math.random() * onScreen.size)] as HTMLElement | undefined
          if (tile) tile.dataset.glint = ''
          wander()
        },
        500 + Math.random() ** 2 * 3400,
      )
    }
    wander()
    return () => clearTimeout(timer)
  }, [])
}
