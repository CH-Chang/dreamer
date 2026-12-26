import { CanvasTexture, LinearFilter } from 'three'
import type { Uniforms } from './uniforms'

// The water covers the page's own heading, so the scene paints the same letters at the same place.
export function createTitle(u: Uniforms) {
  const place = { x: 0, y: -9, width: 1, height: 1, sink: -9 }
  let drawn = ''
  let heading: Element | null = null

  return {
    place,
    isShown: () => heading !== null && heading.isConnected,

    forget: () => {
      drawn = ''
    },

    // Tells whether the title changed, came or went.
    measure(width: number, height: number) {
      const letters = [...document.querySelectorAll<HTMLElement>('[data-scene-title] > span')]
      const wasShown = heading !== null
      heading = letters[0] ?? null
      if (!heading) return wasShown
      const { font, fontSize } = getComputedStyle(letters[0])
      const size = parseFloat(fontSize)
      const pad = size * 0.08
      const boxes = letters.map((letter) => letter.getBoundingClientRect())
      const left = Math.min(...boxes.map((box) => box.left)) - pad
      const top = Math.min(...boxes.map((box) => box.top)) - pad
      const bottom = Math.max(...boxes.map((box) => box.bottom))
      const wide = Math.max(...boxes.map((box) => box.right)) + pad - left
      const tall = bottom + pad - top
      const fromTop = top + window.scrollY
      const { x, y } = place
      place.x = (left - width / 2) / height
      place.y = 1 - (fromTop + tall) / height
      place.width = wide / height
      place.height = tall / height
      place.sink = 1 - (bottom + window.scrollY - size * 0.27) / height

      const look = [font, wide, tall].join()
      if (look === drawn) return !wasShown || x !== place.x || y !== place.y
      drawn = look
      const scale = Math.min(devicePixelRatio, 1.5)
      const canvas = Object.assign(document.createElement('canvas'), {
        width: Math.ceil(wide * scale),
        height: Math.ceil(tall * scale),
      })
      const pen = canvas.getContext('2d')!
      pen.scale(scale, scale)
      pen.font = font
      pen.fillStyle = '#fff'
      const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = pen.measureText('夢')
      letters.forEach((letter, i) =>
        pen.fillText(
          letter.textContent,
          boxes[i].left - left,
          boxes[i].top - top + (boxes[i].height - up - down) / 2 + up,
        ),
      )
      u.title.value?.dispose()
      u.title.value = Object.assign(new CanvasTexture(canvas), { generateMipmaps: false, minFilter: LinearFilter })
      return true
    },
  }
}
