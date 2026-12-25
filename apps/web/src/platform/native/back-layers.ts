import { useEffectEvent, useLayoutEffect, type RefObject } from 'react'

interface BackLayer {
  close: () => void
  surface?: RefObject<HTMLElement | null>
}

const layers: BackLayer[] = []

export const topLayer = () => layers.at(-1)

export function useBackLayer(open: boolean, close: () => void, surface?: RefObject<HTMLElement | null>) {
  const closeLatest = useEffectEvent(close)

  useLayoutEffect(() => {
    if (!open) return
    const layer: BackLayer = { close: () => closeLatest(), surface }
    layers.push(layer)
    return () => void layers.splice(layers.indexOf(layer), 1)
  }, [open, surface])
}
