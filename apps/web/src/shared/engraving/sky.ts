import { seeded } from '../motifs/seed'
import type { Point, Press, Work } from './press'
import { circle, clamp, ease, grey, mix, ramp, spot, starShape, TAU } from './shapes'

export type Moon = [x: number, y: number, radius: number]

interface Chart {
  stars: [x: number, y: number, size: number][]
  lines: number[][]
}

// Leo, Scorpius, Pegasus and Orion, one for each season.
export const CHARTS: Chart[] = [
  { stars: [[0.72, 0.8, 3], [0.7, 0.6, 2], [0.62, 0.46, 3], [0.66, 0.3, 2], [0.82, 0.18, 2], [0.9, 0.27, 2], [0.2, 0.42, 2], [0.22, 0.64, 2], [0, 0.62, 3]], lines: [[0, 1, 2, 3, 4, 5], [2, 6, 8, 7, 0]] },
  { stars: [[0.9, 0.05, 2], [0.95, 0.2, 2], [0.93, 0.36, 2], [0.78, 0.26, 2], [0.7, 0.32, 4], [0.64, 0.42, 2], [0.52, 0.62, 2], [0.5, 0.75, 2], [0.48, 0.88, 2], [0.36, 0.95, 2], [0.2, 0.93, 2], [0.1, 0.82, 2], [0.13, 0.75, 2], [0.2, 0.68, 3]], lines: [[0, 3], [1, 3], [2, 3], [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]] },
  { stars: [[0.08, 0.2, 3], [0.55, 0.22, 3], [0.58, 0.68, 3], [0.1, 0.65, 2], [0.74, 0.78, 2], [0.8, 0.82, 2], [1, 0.62, 3], [0.78, 0.1, 2], [0.92, 0.02, 2]], lines: [[0, 1, 2, 3, 0], [2, 4, 5, 6], [1, 7, 8]] },
  { stars: [[0.25, 0.14, 4], [0.68, 0.2, 3], [0.56, 0.5, 2], [0.49, 0.53, 2], [0.42, 0.56, 2], [0.32, 0.92, 2], [0.76, 0.86, 4], [0.47, 0, 2]], lines: [[7, 0, 4, 3, 2, 1, 7], [4, 5], [2, 6], [0, 1], [5, 6]] },
]

export function starChart({ stroke, fill, ink }: Press, season: number, x: number, y: number, size: number, seen: number) {
  const { stars, lines } = CHARTS[season]
  const at = ([sx, sy]: number[]): Point => [x + sx * size, y + sy * size]
  const path = new Path2D()
  for (const line of lines) line.forEach((i, k) => path[k ? 'lineTo' : 'moveTo'](...at(stars[i])))
  stroke(path, 2.4, ink.ground, seen * 0.8)
  stroke(path, 0.8, ink.leaf, seen * 0.8)
  for (const star of stars) {
    const [px, py] = at(star)
    const shape = starShape(px, py, star[2] * 2.1)
    stroke(shape, 3, ink.ground, seen)
    fill(shape, ink.leaf, seen)
  }
  return stars.map(at)
}

const SKY = [[0, 0.05, 0.17], [4.5, 0.06, 0.24], [6.3, 0.24, 0.82], [9, 0.5, 0.8], [15.5, 0.52, 0.78], [17.6, 0.2, 0.8], [19.3, 0.07, 0.26], [24, 0.05, 0.17]]
export const skyAt = (hour: number) => {
  const i = SKY.findIndex((_, k) => hour <= SKY[k + 1][0])
  const [a, b] = [SKY[i], SKY[i + 1]]
  const t = ease((hour - a[0]) / (b[0] - a[0]))
  const night = clamp(hour < 12 ? (6.6 - hour) / 1.6 : (hour - 17.2) / 1.6)
  return { top: mix(a[1], b[1], t), low: mix(a[2], b[2], t), night }
}

export interface SkyOptions {
  hour: number
  seed: number
  moon: Moon
  floor: number
  halo?: boolean
  gap?: number
}

export function* cutSky(
  press: Press,
  { hour, seed, moon, floor, halo, gap = 5.5 }: SkyOptions,
): Work<number> {
  const { layer, fill, stroke, ink, w, h } = press
  const { top, low, night } = skyAt(hour)
  const random = seeded(seed)
  const clouds = Array.from({ length: 5 }, () => [random() * w, floor * (0.2 + random() * 0.72), w * (0.2 + random() * 0.3), 6 + random() * 12, random()])
  const rising = hour < 12
  const day = 1 - night
  const near = Math.abs(hour - (rising ? 6.3 : 17.6)) < 1.7
  const sun = [w * (rising ? 0.14 : 0.7), floor - h * 0.08]
  const high: Moon | null = day > 0.6 && gap > 4 && !near ? [w * mix(h > 500 ? 0.13 : 0.2, h > 500 ? 0.24 : 0.36, clamp((hour - 7) / 9)), floor * (0.6 - Math.sin(clamp((hour - 6) / 12) * Math.PI) * 0.12), Math.min(w, h) * 0.035] : null
  yield* layer({
    gap,
    weight: ink.isDark ? mix(0.5, 1, night) : mix(1, 0.78, night),
    warp: (u, v) => Math.sin(u * 0.012 + v * 0.01) * 3,
    paint: (c) => {
      ramp(c, 0, floor, top, mix(top, low, 0.3), low)
      if (near) {
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * TAU
          c.fillStyle = grey(i % 2 ? 1 : 0, i % 2 ? 0.34 : 0.16)
          c.beginPath()
          c.moveTo(sun[0], sun[1])
          c.lineTo(sun[0] + Math.cos(a - 0.045) * h * 2, sun[1] + Math.sin(a - 0.05) * h * 2)
          c.lineTo(sun[0] + Math.cos(a + 0.05) * h * 2, sun[1] + Math.sin(a + 0.05) * h * 2)
          c.fill()
        }
        spot(c, sun[0], sun[1], w * 0.6, h * 0.34, 1, 0.8)
      }
      for (const [x, y, rx, ry, light] of clouds) {
        spot(c, x, y + ry * 0.5, rx, ry, night > 0.5 ? 0.02 : 0.3, 0.5)
        spot(c, x, y, rx, ry * 0.7, night > 0.5 ? 0.42 : 1, 0.4 + light * 0.4)
      }
      const [x, y, r] = moon
      spot(c, x, y, r * 2.6, r * 2.6, night > 0.5 ? 0.5 : 0.95, 0.75, 0.3)
      if (high) {
        c.globalCompositeOperation = 'destination-out'
        spot(c, high[0], high[1], high[2] * 4.4, high[2] * 4.4, 1, 1, 0.5)
        c.globalCompositeOperation = 'source-over'
      }
      if (halo) {
        c.strokeStyle = grey(0.85, 0.8)
        c.lineWidth = r * 0.12
        c.beginPath()
        c.arc(x, y, r * 1.72, 0, TAU)
        c.stroke()
      }
    },
  })
  if (near && gap > 4) {
    const r = Math.min(w, h) * 0.06
    fill(circle(sun[0], sun[1], r * 1.18), ink.ground)
    fill(circle(sun[0], sun[1], r), ink.leaf)
    stroke(circle(sun[0], sun[1], r * 1.18), 1, ink.line)
  }
  if (high) {
    const [sx, sy, r] = high
    const rays = new Path2D()
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU
      const reach = r * (i % 2 ? 1.9 : 2.7)
      rays.moveTo(sx + Math.cos(a) * r * 1.35, sy + Math.sin(a) * r * 1.35)
      rays.lineTo(sx + Math.cos(a) * reach, sy + Math.sin(a) * reach)
    }
    stroke(rays, 1, ink.line)
    fill(circle(sx, sy, r), ink.leaf)
    stroke(circle(sx, sy, r), 1, ink.cut)
    stroke(circle(sx, sy, r * 1.2), 0.8, ink.line)
    for (const [cx, cy, wide] of h > 500 ? [[0.26, 0.8, 0.28], [0.8, 0.88, 0.22]] : [[0.22, 0.86, 0.28]]) yield* cumulus(press, w * cx + (random() - 0.5) * w * 0.1, floor * cy, w * wide, sx)
  }
  return night
}

export function* cumulus({ layer, stroke }: Press, x: number, y: number, wide: number, light: number): Work {
  const shape = new Path2D()
  const puffs = [[-0.36, 0.1], [-0.17, 0.17], [0.06, 0.22], [0.27, 0.15], [0.42, 0.08]].map(([at, r]) => [x + at * wide, y - r * wide * 0.5, r * wide])
  for (const [px, py, r] of puffs) {
    shape.moveTo(px - r, y)
    shape.arc(px, py, r, Math.PI, TAU)
    shape.lineTo(px + r, y)
    shape.closePath()
  }
  stroke(shape, 2.2)
  yield* layer({
    shape,
    gap: 3.4,
    box: [x - wide, y - wide * 0.5, x + wide, y],
    warp: (u) => Math.sin(((u - x) / wide) * 9) ** 2 * -5,
    paint: (c) => {
      ramp(c, y - wide * 0.3, y, 0.95, 0.35)
      for (const [px, py, r] of puffs) spot(c, px + Math.sign(light - px) * r * 0.3, py - r * 0.3, r, r, 1, 0.8)
    },
  })
}
