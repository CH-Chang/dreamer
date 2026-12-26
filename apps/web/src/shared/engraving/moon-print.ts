import { litPath } from './moon'
import type { Press, Work } from './press'
import { circle, clamp, ease, placed, starShape, TAU, wave } from './shapes'

const TILT = -14
const SEAS = [[-0.35, -0.38, 0.34, 0.26], [0.18, -0.42, 0.24, 0.2], [0.42, -0.12, 0.2, 0.24], [-0.52, 0.06, 0.24, 0.34], [-0.2, 0.34, 0.2, 0.16], [0.68, -0.3, 0.12, 0.16], [0.36, 0.2, 0.16, 0.12]]
const PITS = [[0.1, 0.66, 0.09], [-0.32, 0.0, 0.055], [0.44, 0.5, 0.06], [-0.6, 0.42, 0.05], [0.62, 0.14, 0.05], [-0.1, -0.7, 0.06]]

export function* cutMoon(press: Press, x: number, y: number, r: number, phase: number): Work {
  const { layer, fill, stroke, ink, ctx } = press
  const disc = circle(x, y, r)
  fill(disc, ink.ground)
  const lit = placed(litPath(phase, r), x, y, 1, TILT)
  fill(lit, ink.leaf, ink.isDark ? 0.34 : 0.92)
  const a = phase * TAU
  const tilt = (TILT * Math.PI) / 180
  const lx = Math.sin(a) * Math.cos(tilt)
  const ly = Math.sin(a) * Math.sin(tilt)
  const lz = -Math.cos(a)
  const size = Math.ceil(r)
  const tile = document.createElement('canvas')
  tile.width = tile.height = size
  const context = tile.getContext('2d')!
  const image = context.createImageData(size, size)
  for (let j = 0; j < size; j++) {
    if (j % 8 === 7) yield
    for (let i = 0; i < size; i++) {
      const nx = (i / size) * 2 - 1
      const ny = (j / size) * 2 - 1
      const d = nx * nx + ny * ny
      if (d >= 1) continue
      const light = clamp((nx * lx + ny * ly + Math.sqrt(1 - d) * lz) * 1.7 + 0.04)
      let face = 1
      for (const [sx, sy, sw, sh] of SEAS) {
        const q = ((nx - sx) / sw) ** 2 + ((ny - sy) / sh) ** 2 + (wave(nx * 7, 3) + wave(ny * 7, 5) - 1) * 0.6
        face -= 0.46 * ease(clamp(1.25 - q))
      }
      const tone = Math.max(Math.sqrt(light) * clamp(face, 0.36), ink.isDark ? 0.12 : 0.1)
      const p = (j * size + i) * 4
      image.data[p] = image.data[p + 1] = image.data[p + 2] = tone * 255
      image.data[p + 3] = 255
    }
  }
  context.putImageData(image, 0, 0)
  yield* layer({
    shape: disc,
    isClear: true,
    box: [x - r, y - r, x + r, y + r],
    gap: Math.max(1.7, r / 30),
    angle: 0.5,
    cross: r > 40 ? 1.1 : 0,
    warp: (u, v) => {
      const across = (u - x) / r
      return Math.abs(across) < 1 ? Math.sqrt(1 - across * across) * r * 0.2 * (1 - Math.abs(v - y) / r) : 0
    },
    colour: ink.line,
    paint: (c) => c.drawImage(tile, x - r, y - r, r * 2, r * 2),
  })
  if (r > 40) {
    ctx.save()
    ctx.clip(lit)
    for (const [px, py, pr] of PITS) {
      stroke(circle(x + px * r, y + py * r, pr * r), 0.8, ink.cut, 0.7)
      stroke(circle(x + px * r, y + py * r, pr * r * 0.4), 0.8, ink.cut, 0.5)
    }
    ctx.restore()
  }
  stroke(disc, r > 40 ? 1.2 : 0.8, ink.line, 0.9)
}

export function lunarRing({ stroke, fill, ink }: Press, x: number, y: number, r: number, phase: number) {
  const ring = new Path2D()
  const today = Math.round(phase * 30) % 30
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * TAU - TAU / 4
    const long = i % 5 ? 4 : 9
    ring.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r)
    ring.lineTo(x + Math.cos(a) * (r + long), y + Math.sin(a) * (r + long))
  }
  const colour = ink.isDark ? ink.leaf : ink.etch
  stroke(circle(x, y, r), 0.8, colour, 0.6)
  stroke(ring, 0.8, colour, 0.75)
  const a = (today / 30) * TAU - TAU / 4
  const px = x + Math.cos(a) * r
  const py = y + Math.sin(a) * r
  fill(circle(px, py, 6), ink.ground)
  fill(starShape(px, py, 8), ink.leaf)
  if (!ink.isDark) stroke(starShape(px, py, 8), 0.7, ink.etch)
}
