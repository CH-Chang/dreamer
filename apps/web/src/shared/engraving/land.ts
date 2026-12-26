import { seeded } from '../motifs/seed'
import type { Point, Press, Work } from './press'
import { circle, clamp, leafAt, ramp, spot, TAU, wave } from './shapes'

export const ridgeOf = (seed: number, base: number, height: number, scale: number) => (x: number) => base - (wave(x / scale, seed) * 0.7 + wave((x / scale) * 2.7, seed + 1) * 0.3) * height
type Ridge = (x: number) => number

const under = (ridge: Ridge, w: number, h: number) => {
  const path = new Path2D()
  path.moveTo(-9, h + 9)
  for (let x = -9; x <= w + 9; x += 4) path.lineTo(x, ridge(x))
  path.lineTo(w + 9, h + 9)
  path.closePath()
  return path
}
export function* cutHill(
  { layer, w, h }: Press,
  ridge: Ridge,
  tones: number[],
  { gap = 5, light = 0.6, cross = 0, edge = 1 } = {},
): Work {
  const top = Math.min(...Array.from({ length: 40 }, (_, i) => ridge((i / 39) * w)))
  yield* layer({
    shape: under(ridge, w, h),
    gap,
    cross,
    edge,
    rows: Array.from({ length: Math.ceil((h - top + 60) / gap) }, (_, k): Point => [k * gap + 2, gap]),
    box: [0, 0, w, 0.001],
    warp: ridge,
    paint: (c) => {
      ramp(c, top, top + (h - top) * 0.8, ...tones)
      spot(c, w * light, top, w * 0.45, (h - top) * 0.45, 0.8, 0.5)
    },
  })
}

export function pine({ fill, stroke, ink }: Press, x: number, y: number, tall: number, random: () => number, alpha = 1) {
  const wide = tall * 0.2
  const body = new Path2D()
  const boughs = new Path2D()
  body.moveTo(x, y - tall)
  const tiers = Math.max(5, Math.round(tall / 9))
  const right: Point[] = []
  for (let i = 1; i <= tiers; i++) {
    const t = i / tiers
    const reach = wide * t ** 0.8 * (0.8 + random() * 0.4)
    const level = y - tall + tall * 0.94 * t
    body.lineTo(x - reach, level)
    body.lineTo(x - reach * 0.55, level - 1)
    right.push([x + reach * 0.55, level - 1], [x + reach, level])
    boughs.moveTo(x, level - tall * 0.08)
    boughs.quadraticCurveTo(x + reach * 0.4, level - tall * 0.02, x + reach, level)
    boughs.moveTo(x, level - tall * 0.05)
    boughs.quadraticCurveTo(x + reach * 0.3, level, x + reach * 0.62, level + 1)
    boughs.moveTo(x, level - tall * 0.08)
    boughs.quadraticCurveTo(x - reach * 0.4, level - tall * 0.02, x - reach, level)
  }
  for (const point of right.reverse()) body.lineTo(...point)
  body.closePath()
  fill(body, ink.ground)
  if (!ink.isDark) fill(body, ink.etch, 0.45 * alpha)
  boughs.moveTo(x, y - tall)
  boughs.lineTo(x, y)
  stroke(boughs, Math.min(1, 0.5 + tall / 160), ink.etch, alpha)
}

export function* cutSea({ layer, w, h }: Press, line: number, light: number, deep = 0.08): Work {
  const rows: Point[] = []
  for (let y = 1, gap = 2.4; y < h - line + 20; y += gap, gap *= 1.055) rows.push([y, gap])
  const shape = new Path2D()
  shape.rect(-9, line, w + 18, h)
  yield* layer({
    shape,
    rows,
    box: [0, line, w, line + 0.001],
    warp: (u, v) => Math.sin(u * (0.12 / (1 + (v - line) * 0.012)) + v * 1.7) * (v - line) * 0.018,
    paint: (c) => {
      ramp(c, line, h, deep + 0.22, deep + 0.06, deep)
      const random = seeded(7)
      for (let i = 0; i < 90; i++) {
        const t = random()
        const y = line + t ** 1.5 * (h - line)
        const reach = 10 + t * w * 0.2
        const x = light + (random() - 0.5) * reach * 2
        spot(c, x, y, 8 + t * 40, 2 + t * 5, 1, 0.9)
      }
      for (let i = 0; i < 26; i++) {
        const t = random()
        spot(c, random() * w, line + t * (h - line), 20 + t * 60, 2 + t * 4, 0.6, 0.5)
      }
    },
  })
}

export function* cloudBank({ layer, stroke, w, h }: Press, y: number, size: number, seed: number, tone: number, light: number): Work {
  const random = seeded(seed)
  const shape = new Path2D()
  const puffs: [number, number, number][] = []
  for (let x = -size; x < w + size; x += size * (0.55 + random() * 0.35)) puffs.push([x, y + (random() - 0.5) * size * 0.5, size * (0.45 + random() * 0.4)])
  for (const [x, py, r] of puffs) {
    shape.moveTo(x - r, h + 9)
    shape.arc(x, py, r, Math.PI, TAU)
    shape.lineTo(x + r, h + 9)
    shape.closePath()
  }
  stroke(shape, 2.2)
  yield* layer({
    shape,
    gap: clamp(size / 11, 1.8, 5),
    box: [0, y - size * 1.6, w, Math.min(h, y + size * 3)],
    warp: (u) => Math.sin((u / size) * 1.4) ** 2 * -size * 0.16,
    paint: (c) => {
      ramp(c, y - size, y + size * 1.8, tone * 0.6, tone * 0.3, 0.02)
      for (const [x, py, r] of puffs) {
        spot(c, x, py + r * 0.4, r * 1.1, r, 0.03, 0.8)
        spot(c, x + r * Math.sign(light - x) * 0.25, py - r * 0.45, r * 0.8, r * 0.6, 1, tone)
      }
    },
  })
}

export function branch(press: Press, season: number, seed: number, x: number, y: number, size: number) {
  const { stroke, fill, ink } = press
  const random = seeded(seed)
  const tips: [x: number, y: number, turn: number, depth: number][] = []
  const grow = (px: number, py: number, length: number, turn: number, width: number, depth: number) => {
    let [cx, cy] = [px, py]
    const path = new Path2D()
    path.moveTo(cx, cy)
    for (let i = 0; i < 5; i++) {
      turn += (random() - 0.5) * 0.36 + 0.05
      cx += (Math.cos(turn) * length) / 5
      cy += (Math.sin(turn) * length) / 5
      path.lineTo(cx, cy)
      tips.push([cx, cy, turn, depth])
      if (depth && i > 0) grow(cx, cy, length * (0.5 - i * 0.05), turn + (i % 2 ? 0.8 : -0.75), width * 0.55, depth - 1)
    }
    stroke(path, width + 3, ink.ground)
    stroke(path, width, ink.etch)
  }
  grow(x, y, size, 0.32, Math.max(1.6, size / 48), 2)
  tips.forEach(([tx, ty, turn, depth], i) => {
    if (depth === 2 && i < 12) return
    const leaf = clamp(size * 0.052, 5, 14)
    if (season === 3) {
      if (i % 9 === 0) {
        fill(circle(tx, ty + 5, 2.6), ink.leaf)
        stroke(circle(tx, ty + 5, 2.6), 0.7)
      }
      return
    }
    if (season === 0) {
      if (i % 3) return
      for (let p = 0; p < 5; p++) {
        const petal = leafAt(tx, ty, leaf * 0.62, p * 72 + i * 20)
        fill(petal, ink.isDark ? ink.leaf : ink.ground)
        stroke(petal, 0.7, ink.cut)
      }
      return
    }
    if (season === 2 && random() < 0.4) return
    for (const side of [-1, 1]) {
      const shape = leafAt(tx, ty, leaf * (0.8 + random() * 0.6), (turn * 180) / Math.PI + side * (38 + random() * 24))
      fill(shape, season === 2 && random() < 0.55 ? ink.leaf : ink.ground)
      stroke(shape, 0.8)
    }
  })
}

export type Wick = [x: number, y: number, radius: number]

export function* candle({ layer, stroke }: Press, x: number, y: number, tall: number, lit = true): Work<Wick> {
  const r = tall * 0.13
  const shape = new Path2D()
  shape.moveTo(x - r, y)
  shape.lineTo(x - r, y - tall)
  shape.quadraticCurveTo(x - r * 0.4, y - tall - r * 0.5, x, y - tall + r * 0.1)
  shape.quadraticCurveTo(x + r * 0.6, y - tall - r * 0.35, x + r, y - tall + r * 0.4)
  shape.lineTo(x + r, y)
  shape.quadraticCurveTo(x, y + r * 0.7, x - r, y)
  yield* layer({
    shape,
    gap: Math.max(1.7, r / 4),
    edge: 1,
    box: [x - r, y - tall - r, x + r, y + r],
    warp: (u) => (1 - ((u - x) / r) ** 2) * r * 0.25,
    paint: (c) => {
      ramp(c, y - tall, y, lit ? 0.95 : 0.6, 0.4, 0.2)
      spot(c, x + r, y - tall / 2, r * 1.1, tall, 0.02, 0.8)
    },
  })
  const drip = new Path2D()
  drip.moveTo(x - r * 0.4, y - tall + r * 0.2)
  drip.lineTo(x - r * 0.42, y - tall * 0.66)
  drip.moveTo(x + r * 0.45, y - tall + r * 0.4)
  drip.lineTo(x + r * 0.42, y - tall * 0.8)
  drip.moveTo(x, y - tall)
  drip.lineTo(x + 0.6, y - tall - r * 0.8)
  stroke(drip, 1)
  return [x + 0.6, y - tall - r * 0.6, r]
}
