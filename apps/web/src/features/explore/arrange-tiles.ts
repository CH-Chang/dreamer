import type { ArtworkKind } from '@dreamer/core'

export type TileShape = 'tall' | 'wide' | undefined

const BIG_EVERY = 4

// Tiles take cells in reading order. One is wide only where the next cell is free, so no hole is left behind.
export function arrangeTiles(covers: (ArtworkKind | undefined)[], columns: number): TileShape[] {
  const taken = new Set<number>()
  let cell = 0
  let sinceBig = BIG_EVERY - 1

  return covers.map((cover) => {
    while (taken.has(cell)) cell++
    const start = cell++
    sinceBig++
    if (!cover || sinceBig < BIG_EVERY) return undefined
    if (cover === 'comic') {
      taken.add(start + columns)
      sinceBig = 0
      return 'tall'
    }
    if (cell % columns === 0 || taken.has(cell)) return undefined
    cell++
    sinceBig = 0
    return 'wide'
  })
}
