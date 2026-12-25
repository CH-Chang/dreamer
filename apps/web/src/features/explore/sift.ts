import { useLayoutEffect, type RefObject } from 'react'
import { prefersReducedMotion } from '../../shared/ui/motion/useReducedMotionSafe'

let before: Map<string, DOMRect> | null = null

const tilesIn = (root: ParentNode) => root.querySelectorAll<HTMLElement>('[data-tile]')

export function rememberTilePlaces() {
  if (prefersReducedMotion()) return
  before = new Map()
  for (const tile of tilesIn(document)) {
    const place = tile.getBoundingClientRect()
    if (place.width && place.bottom > 0 && place.top < window.innerHeight) before.set(tile.dataset.tile!, place)
  }
}

// Tiles that stay after filtering glide from where they were.
export function useSiftedTiles(list: RefObject<HTMLElement | null>, order: unknown) {
  useLayoutEffect(() => {
    const places = before
    before = null
    if (!places || !list.current) return
    const moves = [...tilesIn(list.current)].flatMap((tile) => {
      const old = places.get(tile.dataset.tile!)
      return old ? [{ tile, old, now: tile.getBoundingClientRect() }] : []
    })
    for (const { tile, old, now } of moves) {
      const from = `translate(${old.left - now.left}px, ${old.top - now.top}px) scale(${old.width / now.width}, ${old.height / now.height})`
      tile.animate(
        { transformOrigin: ['0 0', '0 0'], transform: [from, 'none'] },
        { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      )
    }
  }, [list, order])
}
