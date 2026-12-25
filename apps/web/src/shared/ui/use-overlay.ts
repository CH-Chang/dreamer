import { useEffect, useEffectEvent, type RefObject } from 'react'
import { useBackLayer } from '../../platform/native'

const overlays: object[] = []

// Everything that opens above the page registers here, so one Escape closes only the topmost.
export function useOverlay(open: boolean, close: () => void, surface?: RefObject<HTMLElement | null>) {
  const onClose = useEffectEvent(close)
  useBackLayer(open, close, surface)

  useEffect(() => {
    if (!open) return
    const overlay = {}
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || overlays.at(-1) !== overlay) return
      event.preventDefault()
      event.stopImmediatePropagation()
      onClose()
    }
    overlays.push(overlay)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      overlays.splice(overlays.indexOf(overlay), 1)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])
}
