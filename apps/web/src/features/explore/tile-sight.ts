import { useEffect, useState } from 'react'

const STAGGER_MS = 45

export const tileElementId = (dreamId: string) => `tile-${dreamId}`

const nearListeners = new WeakMap<Element, (isNear: boolean) => void>()

const nearby = new IntersectionObserver(
  (entries) => entries.forEach(({ target, isIntersecting }) => nearListeners.get(target)?.(isIntersecting)),
  { rootMargin: '100% 0px' },
)

const visible = new IntersectionObserver(
  (entries) => {
    let rising = 0
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue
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
    }
  }, [element])

  return { ref: setElement, isNear }
}
