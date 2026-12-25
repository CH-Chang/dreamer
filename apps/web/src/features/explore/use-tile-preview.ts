import { useEffect, useRef, useState, type PointerEvent } from 'react'

const PREVIEW_DELAY_MS = 400

// Only a mouse rests on a tile, and on one at a time, so at most one video plays.
export function useTilePreview(enabled: boolean) {
  const [previewing, setPreviewing] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(timer.current), [])

  return {
    previewing,
    handlers: enabled
      ? {
          onPointerEnter: ({ pointerType }: PointerEvent) => {
            if (pointerType === 'mouse') timer.current = setTimeout(() => setPreviewing(true), PREVIEW_DELAY_MS)
          },
          onPointerLeave: () => {
            clearTimeout(timer.current)
            setPreviewing(false)
          },
        }
      : undefined,
  }
}
