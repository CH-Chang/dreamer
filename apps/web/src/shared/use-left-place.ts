import { useLayoutEffect } from 'react'
import { useNavigationType } from 'react-router-dom'

const places = new Map<string, { scrollY: number; elementId: string }>()

// Remembers where a list was left and which item was opened, for coming back to it.
export function useLeftPlace(key: string) {
  const isReturning = useNavigationType() === 'POP'

  useLayoutEffect(() => {
    const place = places.get(key)
    places.delete(key)
    if (!isReturning || !place) return
    window.scrollTo(0, place.scrollY)
    document.getElementById(place.elementId)?.focus({ preventScroll: true })
    // Only the first render after coming back has a place to restore.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (elementId: string) => places.set(key, { scrollY: window.scrollY, elementId })
}
