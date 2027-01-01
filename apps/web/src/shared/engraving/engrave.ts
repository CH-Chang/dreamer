import { hashOf } from '../motifs/seed'
import type { CoverKind } from './cover-of'
import { covers } from './covers'
import { openPress, readInk } from './press'
import { draw } from './queue'

// A cover of an exact size in pixels, for a picture that leaves the app.
export function engrave(kind: CoverKind, seed: string, width: number, height: number, scale: number) {
  const canvas = document.createElement('canvas')
  const press = openPress(canvas, width / scale, height / scale, readInk(), undefined, scale)
  if (!press) return { finished: Promise.reject(new Error('no canvas')), cancel: () => {} }
  let cancel = () => {}
  const finished = new Promise<HTMLCanvasElement>((resolve) => {
    cancel = draw(covers[kind](press, hashOf(seed) & 1023), () => resolve(canvas), { isUrgent: true })
  })
  return { finished, cancel }
}
