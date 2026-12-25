import type { ArtworkKind } from '@dreamer/core'
import { describe, expect, it } from 'vitest'
import { arrangeTiles } from '../arrange-tiles'

const kinds: (ArtworkKind | undefined)[] = ['comic', undefined, 'video', 'video', 'comic', undefined, 'comic']
const mixed = Array.from({ length: 200 }, (_, index) => kinds[(index * index + index) % kinds.length])

// Places tiles the way a grid without dense packing does.
function place(columns: number) {
  const cells = new Map<number, number>()
  const starts: number[] = []
  let cell = 0
  arrangeTiles(mixed, columns).forEach((shape, tile) => {
    const isFree = () => !cells.has(cell) && (shape !== 'wide' || (!cells.has(cell + 1) && (cell + 1) % columns > 0))
    while (!isFree()) cell++
    starts.push(cell)
    cells.set(cell, tile)
    if (shape === 'tall') cells.set(cell + columns, tile)
    if (shape === 'wide') cells.set(cell + 1, tile)
  })
  return { cells, starts }
}

describe('tile shapes', () => {
  it.each([3, 4, 5, 6])('leaves no hole and keeps the order in %i columns', (columns) => {
    const { cells, starts } = place(columns)
    for (let cell = 0; cell <= starts.at(-1)!; cell++) expect(cells.has(cell)).toBe(true)
    expect(starts).toEqual([...starts].sort((a, b) => a - b))
  })

  it('stretches pictures only, comics down and videos across', () => {
    const shapes = arrangeTiles(mixed, 4)
    shapes.forEach((shape, index) => {
      if (shape) expect(mixed[index]).toBe(shape === 'tall' ? 'comic' : 'video')
    })
    expect(new Set(shapes)).toEqual(new Set(['tall', 'wide', undefined]))
  })

  it('never reshapes tiles when more are loaded', () => {
    expect(arrangeTiles(mixed, 3).slice(0, 50)).toEqual(arrangeTiles(mixed.slice(0, 50), 3))
  })
})
