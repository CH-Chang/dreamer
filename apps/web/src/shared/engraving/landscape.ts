import { seeded } from '../motifs/seed'
import type { Living } from './air'
import type { CoverKind } from './cover-of'
import { branch, candle, cloudBank, cutHill, cutSea, pine, ridgeOf } from './land'
import { phaseOf } from './moon'
import { cutMoon, lunarRing } from './moon-print'
import type { Point, Press, Work } from './press'
import { circle, clamp, mix, starShape, TAU, wave } from './shapes'
import { cutSky, type Moon, starChart } from './sky'

export interface Landscape extends Living {
  mound: (x: number) => number
}

const seasonOf = (date: Date) => Math.floor(((date.getMonth() + 10) % 12) / 3)
const seedOf = (date: Date) => date.getFullYear() * 372 + date.getMonth() * 31 + date.getDate()

export function* cutLandscape(press: Press, date: Date, hour: number, isTall: boolean, cover?: CoverKind): Work<Landscape> {
  const { w, h, fill, ink, stroke } = press
  const seed = seedOf(date)
  const season = seasonOf(date)
  const phase = phaseOf(date)
  const random = seeded(seed)
  const radius = Math.min(w * 0.21, h * 0.2)
  const floor = h * (isTall ? 0.66 : 0.68)
  const turn = ((hour - 12 - 24 * phase) / 24) * TAU
  const moon: Moon = [
    w * (isTall ? 0.6 : 0.68) + Math.sin(turn) * w * 0.05,
    h * (isTall ? 0.31 : 0.36) - Math.cos(turn) * h * 0.03,
    radius,
  ]
  const [moonX, moonY] = moon
  const night = yield* cutSky(press, { hour, seed, moon, floor, halo: phase > 0.46 && phase < 0.54 })

  const stars: Point[] = []
  if (night > 0.05) {
    for (let i = 0; i < (w * h) / 5200; i++) {
      const [x, y, r] = [random() * w, random() * floor * 0.95, 1 + random() ** 4 * 4.5]
      if (Math.hypot(x - moonX, y - moonY) < radius * 1.55) continue
      const star = r > 1.7 ? starShape(x, y, r * 1.7) : circle(x, y, r * 0.7)
      stroke(star, 2.6, ink.ground, night)
      fill(star, ink.leaf, night)
      if (r > 2.2) stars.push([x, y])
    }
    const chart = Math.min(w * 0.27, h * 0.34)
    stars.push(...starChart(press, season, w * (isTall ? 0.1 : 0.07), h * (isTall ? 0.3 : 0.2), chart, night))
  }
  yield* cutMoon(press, ...moon, phase)
  lunarRing(press, moonX, moonY, radius * 1.3, phase)
  yield

  const lift = (1 - night) * (ink.isDark ? 0.08 : 0.3)
  const light = moonX / w
  const far = ridgeOf(seed + 3, floor + h * 0.03, h * 0.17, w * 0.26)
  const middle = ridgeOf(seed + 9, floor + h * 0.09, h * 0.13, w * 0.34)
  yield* cutHill(press, far, [0.42 + lift, 0.26 + lift, 0.2 + lift], { gap: 4, light, edge: 0.9 })

  let living: Living = {}
  if (cover === 'sea') {
    const line = floor + h * 0.045
    yield* cutSea(press, line, moonX, 0.08 + lift * 0.8)
    living = { ripples: [w * 0.56, line + h * 0.03, w, line + h * 0.1] }
  } else if (cover === 'flight') {
    yield* cloudBank(press, floor + h * 0.06, w * 0.13, seed, 0.6 + lift * 0.6, moonX)
    yield* cloudBank(press, floor + h * 0.16, w * 0.19, seed + 5, 0.85, moonX)
    living = { feathers: [w * 0.05, 0, w, h * 0.8] }
  } else {
    yield* cutHill(press, middle, [0.4 + lift, 0.16 + lift, 0.06 + lift], { gap: 4.6, light })
    if (cover === 'forest') {
      for (let row = 0; row < 2; row++) {
        for (let i = 0; i < 12; i++) {
          const x = w * (0.32 + ((i + random() * 0.8) / 12) * 0.74)
          const tall = h * (0.1 + row * 0.06 + random() * 0.07)
          pine(press, x, middle(x) + h * (0.02 + row * 0.05), tall, random, 0.6 + row * 0.4)
        }
        yield
      }
      living = { leaves: [0, 0, w, h * 0.9] }
    } else if (cover) living = { sparks: [w * 0.1, 0, w, floor] }
  }

  const mound = (x: number) => h * (isTall ? 0.86 : 0.87) + (x / w - 0.3) ** 2 * h * 0.3 - wave(x / 60, seed) * 5
  yield* cutHill(press, mound, [0.42 + lift, 0.12 + lift, 0.05 + lift], { gap: 5, light: 0.45, cross: 1 })
  const grass = new Path2D()
  for (let i = 0; i < w / 9; i++) {
    const x = random() * w
    const y = mound(x) + 3 + random() * h * 0.05
    for (const lean of [-4, 0, 5]) {
      grass.moveTo(x, y)
      grass.quadraticCurveTo(x + lean * 0.3, y - 6, x + lean, y - 8 - random() * 6)
    }
  }
  stroke(grass, 0.8)
  yield

  const tall = clamp(h * 0.12, 34, 92)
  const stand = w * (isTall ? 0.72 : 0.8)
  const isLit = night > 0.3
  const wick = yield* candle(press, stand, mound(stand) + tall * 0.14, tall, isLit)
  if (isTall) yield* candle(press, stand + tall * 0.42, mound(stand) + tall * 0.2, tall * 0.62, false)
  branch(press, season, seed, -8, isTall ? h * 0.05 : 10, isTall ? Math.min(w * 0.36, h * 0.42) : Math.min(w * 0.3, h * 0.26))
  return { ...living, moon, stars, wick: isLit ? wick : undefined, mound }
}

export function beastPlace({ mound }: Landscape, w: number, h: number, isTall: boolean, dreams: number) {
  const grown = clamp(Math.log(dreams + 1) / Math.log(366))
  const size = Math.min(w * (isTall ? 0.62 : 0.5), h * 0.62) * mix(0.42, 1, grown)
  const left = w * (isTall ? 0.09 : 0.05)
  return { size, left, top: mound(left + size * 0.45) - size * 0.705 }
}
