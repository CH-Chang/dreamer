import { seeded } from '../motifs/seed'
import type { Living } from './air'
import type { CoverKind } from './cover-of'
import { cloudBank, cutHill, pine, ridgeOf } from './land'
import { cutMoon } from './moon-print'
import type { Box, Point, Press, Work } from './press'
import { circle, clamp, grey, leafAt, mix, placed, ramp, spot, starShape } from './shapes'
import { cutSky, type Moon } from './sky'

function fish({ fill, stroke, ink }: Press, x: number, y: number, size: number, turn: number) {
  const of = (d: string) => placed(d, x, y, size, turn)
  const body = of('M1 0C.7 -.3 .1 -.34 -.5 -.04L-1 -.3L-.86 0L-1 .3L-.5 .04C.1 .34 .7 .3 1 0Z')
  fill(body, ink.ground)
  stroke(body, size > 9 ? 1 : 0.8, ink.line)
  if (size < 7) return
  const lines = of('M.62 -.18C.52 -.06 .52 .06 .62 .18M.36 -.1L.36 .14M.16 -.12L.16 .14M-.04 -.1L-.04 .1M-.24 -.06L-.24 .06M.2 -.26L-.05 -.42L-.12 -.2')
  stroke(lines, 0.8, ink.line)
  fill(of('M.78 -.06a.05 .05 0 1 0 .01 0Z'), ink.line)
}

function* feather(press: Press, x: number, y: number, long: number, turn: number): Work {
  const { layer, stroke, ink } = press
  const of = (d: string) => placed(d, x, y, long, turn)
  const half = (side: number) => {
    let d = 'M.2 0'
    for (let i = 0; i <= 26; i++) {
      const t = i / 26
      const reach = Math.sin(t ** 0.72 * Math.PI) ** 0.75 * (side > 0 ? 0.105 : 0.072) * (i === (side > 0 ? 9 : 15) ? 0.7 : 1)
      d += `L${0.2 + t * 0.8} ${side * reach + Math.sin(t * 2.4) * 0.03}`
    }
    return of(d + 'C.7 .03 .4 .01 .2 0Z')
  }
  const reach = long
  const box: Box = [x - reach, y - reach, x + reach, y + reach]
  const a = (turn * Math.PI) / 180
  for (const side of [-1, 1]) {
    yield* layer({
      shape: half(side),
      gap: clamp(long / 96, 1.7, 4.2),
      angle: a + side * 0.62,
      box,
      edge: 1,
      paint: (c) => {
        ramp(c, y - reach, y + reach, side < 0 ? 0.95 : 0.6, side < 0 ? 0.7 : 0.35)
        spot(c, x, y, reach * 0.5, reach * 0.5, 0.2, 0.5)
      },
    })
  }
  const quill = of('M-.02 .015C.3 .01 .7 .045 .99 .02')
  stroke(quill, Math.max(2.4, long / 70), ink.ground)
  stroke(quill, Math.max(1.1, long / 150), ink.line)
}

export const covers: Record<CoverKind, (press: Press, seed: number) => Work<Living>> = {
  *sea(press, seed) {
    const { layer, w, h, stroke, fill, ink } = press
    const u = w / 400
    const line = h * 0.12
    const floor = h * 0.8
    const r = Math.min(w * 0.25, h * 0.2)
    const [mx, my] = [w * 0.6, floor - r * 0.62]
    const random = seeded(seed)
    yield* layer({
      gap: Math.max(1.9, 5.6 * u ** 0.5),
      warp: (x, y) => Math.sin(x * 0.011 / u ** 0.5 + y * 0.012) * 6 * u + Math.sin(x * 0.034 + y * 0.02) * 1.2 * u,
      paint: (c) => {
        ramp(c, 0, h, 0.46, 0.17, 0.08, 0.05)
        for (let i = 0; i < 7; i++) {
          const x = w * (0.1 + i * 0.15 + random() * 0.05)
          c.fillStyle = grey(0.95, 0.05 + random() * 0.09)
          for (const spread of [0.2, 0.5, 0.8, 1.1, 1.4]) {
            const foot = x - w * 0.04 + (x - w / 2) * 0.35
            c.beginPath()
            c.moveTo(x - w * 0.022 * spread, 0)
            c.lineTo(x + w * 0.022 * spread, 0)
            c.lineTo(foot + w * 0.06 * spread, floor)
            c.lineTo(foot - w * 0.06 * spread, floor)
            c.fill()
          }
        }
        spot(c, mx, my, r * 2.3, r * 2.3, 0.72, 0.95, 0.3)
      },
    })
    yield* cutMoon(press, mx, my, r, 0.46)
    const sand = ridgeOf(seed, floor + h * 0.03, h * 0.07, w * 0.42)
    yield* cutHill(press, sand, [0.62, 0.24, 0.06], { gap: Math.max(1.9, 4.6 * u ** 0.5), light: 0.6 })
    for (let i = 0; i < 17; i++) {
      const t = i / 16
      const a = 3.5 + t * 2.7
      fish(press, w * 0.42 + Math.cos(a) * w * (0.34 + random() * 0.09), h * 0.44 + Math.sin(a) * h * (0.19 + random() * 0.05), (5 + random() * 11) * u, (a * 180) / Math.PI + 92)
    }
    const kelp = new Path2D()
    for (let i = 0; i < 3; i++) {
      const x = w * (0.03 + i * 0.05)
      const tall = h * (0.34 - i * 0.09 + random() * 0.06)
      for (let y = 0; y < tall; y += 9 * u) {
        const px = x + Math.sin(y * 0.03 / u + i) * 8 * u
        kelp[y ? 'lineTo' : 'moveTo'](px, floor + h * 0.05 - y)
        const leaf = leafAt(px, floor + h * 0.05 - y, 15 * u, (y / (9 * u)) % 2 ? -28 : -152)
        fill(leaf, ink.ground)
        stroke(leaf, 0.8)
      }
    }
    stroke(kelp, 1.1)
    const v = u * 1.5
    const [fx, fy] = [w * 0.25, sand(w * 0.25) + 14 * u]
    const of = (d: string) => placed(d, fx, fy, v)
    const coat = of('M-4 -37C-11 -32 -10 -12 -15 0L12 0C9 -12 10 -30 4 -37ZM5 -31L17 -22L15 -19L5 -23Z')
    yield* layer({ shape: coat, gap: Math.max(1.8, 2.8 * v), angle: 1.4, edge: 1.2, paint: (c) => {
        ramp(c, fy - 40 * v, fy, 0.34, 0.1)
        spot(c, fx + 14 * v, fy - 20 * v, 13 * v, 28 * v, 1, 0.9)
      }, box: [fx - 18 * v, fy - 40 * v, fx + 18 * v, fy] })
    const face = of('M-5 -43C-5 -36 5 -36 5.5 -43C5.5 -47 3 -50 0 -50C-3 -50 -5 -47 -5 -43Z')
    const hair = of('M3 -50C-3 -53 -8 -48 -7 -40C-7 -34 -10 -32 -9 -28C-4 -30 -3 -36 -2 -42C0 -45 3 -46 5 -46Z')
    fill(face, ink.isDark ? ink.leaf : ink.ground)
    stroke(face, 1.1)
    fill(hair, ink.cut)
    stroke(hair, 1)
    return { bubbles: [0, line, w, floor * 0.5], rings: [mx, floor + h * 0.04, r] }
  },

  *forest(press, seed) {
    const { layer, w, h, stroke, fill, ink } = press
    const u = w / 400
    const random = seeded(seed)
    const track = h * 0.76
    const moon: Moon = [w * 0.62, h * 0.24, Math.min(w * 0.15, h * 0.12)]
    yield* cutSky(press, { hour: 22, seed, moon, floor: track, gap: Math.max(1.9, 5.2 * u ** 0.5) })
    yield* cutMoon(press, ...moon, 0.4)
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 13; i++) pine(press, ((i + random() * 0.8) / 12) * w, track - (2 - row) * h * 0.035, h * (0.16 + row * 0.07 + random() * 0.1), random, 0.45 + row * 0.25)
    }
    yield* cutHill(press, ridgeOf(seed, track + 4 * u, 6 * u, w * 0.4), [0.4, 0.14, 0.04], { gap: Math.max(1.9, 4.6 * u ** 0.5), light: 0.4 })
    const tall = h * 0.092
    for (let car = 0; car < 3; car++) {
      const long = w * 0.44
      const x = w * -0.16 + car * (long + 7 * u)
      const y = track - tall - 7 * u
      const body = new Path2D()
      body.roundRect(x, y, long, tall, [tall * 0.3, tall * 0.3, 3 * u, 3 * u])
      yield* layer({ shape: body, gap: Math.max(1.7, 3 * u), edge: 1.1, box: [x, y, x + long, y + tall], paint: (c) => ramp(c, y, y + tall, 0.75, 0.2, 0.12, 0.05) })
      for (let i = 0; i < 6; i++) {
        const pane = new Path2D()
        pane.roundRect(x + long * (0.06 + i * 0.152), y + tall * 0.26, long * 0.11, tall * 0.36, 2 * u)
        fill(pane, ink.leaf)
        stroke(pane, 1, ink.cut)
      }
      for (const at of [0.16, 0.26, 0.74, 0.84]) {
        fill(circle(x + long * at, y + tall + 3 * u, 5 * u), ink.ground)
        stroke(circle(x + long * at, y + tall + 3 * u, 5 * u), 1.1)
      }
    }
    const rail = new Path2D()
    rail.moveTo(0, track + 2 * u)
    rail.lineTo(w, track + 2 * u)
    stroke(rail, 1.2)
    for (const [at, wide] of [[0.07, 0.1], [0.36, 0.05], [0.84, 0.14]]) {
      const x = w * at
      const r = (w * wide) / 2
      const trunk = new Path2D(`M${x - r} ${-9}C${x - r * 0.8} ${h * 0.4} ${x - r} ${h * 0.7} ${x - r * 1.9} ${h * 0.93}L${x + r * 2} ${h * 0.93}C${x + r} ${h * 0.7} ${x + r * 0.9} ${h * 0.4} ${x + r * 1.1} ${-9}Z`)
      yield* layer({
        shape: trunk,
        gap: Math.max(1.8, r / 5),
        angle: 0.12,
        cross: 1.3,
        edge: 1.3,
        box: [x - r * 2, 0, x + r * 2, h * 0.94],
        warp: (v) => -(1 - ((v - x) / r) ** 2) * r * 0.3,
        paint: (c) => {
          ramp(c, 0, h, 0.2, 0.1, 0.06)
          const lit = at < 0.6 ? 1 : -1
          spot(c, x + r * lit, h * 0.4, r * 0.9, h * 0.6, 0.95, 0.9)
        },
      })
    }
    const fern = new Path2D()
    for (let i = 0; i < 26; i++) {
      const x = random() * w
      const y = h * (0.9 + random() * 0.1)
      for (let j = -3; j <= 3; j++) {
        fern.moveTo(x, y)
        fern.quadraticCurveTo(x + j * 5 * u, y - 18 * u, x + j * 9 * u, y - (26 - Math.abs(j) * 5) * u)
      }
    }
    stroke(fern, 0.9)
    return { leaves: [0, 0, w, h * 0.85] }
  },

  *flight(press, seed) {
    const { w, h, stroke, fill, ink, layer } = press
    const u = w / 400
    const moon: Moon = [w * 0.68, h * 0.24, Math.min(w * 0.19, h * 0.15)]
    yield* cutSky(press, { hour: 4.9, seed, moon, floor: h * 0.8, gap: Math.max(1.9, 5.6 * u ** 0.5) })
    yield* cutMoon(press, ...moon, 0.56)
    yield* cloudBank(press, h * 0.66, w * 0.13, seed, 0.6, w * 0.68)
    yield* cloudBank(press, h * 0.77, w * 0.19, seed + 4, 0.85, w * 0.68)
    const roofs = [[-0.06, 0.2, 0.1], [0.2, 0.26, 0.06], [0.5, 0.24, 0.11], [0.78, 0.3, 0.07]]
    for (const [at, wide, up] of roofs) {
      const x = w * at
      const long = w * wide
      const y = h * (0.95 - up)
      const roof = new Path2D(`M${x - long * 0.12} ${y + long * 0.34}Q${x + long * 0.2} ${y + long * 0.2} ${x + long * 0.3} ${y}L${x + long * 0.78} ${y}Q${x + long * 0.88} ${y + long * 0.2} ${x + long * 1.14} ${y + long * 0.34}Z`)
      const wall = new Path2D()
      wall.rect(x, y + long * 0.34, long, h)
      yield* layer({ shape: wall, gap: Math.max(1.8, 3.6 * u ** 0.5), edge: 1, box: [x, y, x + long, h], paint: (c) => ramp(c, y, h, 0.14, 0.05) })
      yield* layer({ shape: roof, gap: Math.max(1.7, 3.6 * u), angle: 1.45, edge: 1.1, box: [x - long * 0.2, y, x + long * 1.2, y + long * 0.4], paint: (c) => ramp(c, y, y + long * 0.4, 0.85, 0.25) })
      const pane = new Path2D()
      pane.rect(x + long * 0.42, y + long * 0.5, long * 0.16, long * 0.22)
      fill(pane, ink.leaf)
      stroke(pane, 1, ink.cut)
    }
    const wind = new Path2D()
    for (const [x, y, long] of [[0.04, 0.2, 0.36], [0.1, 0.23, 0.22], [0.46, 0.5, 0.5], [0.58, 0.53, 0.3]]) {
      wind.moveTo(w * x, h * y)
      wind.bezierCurveTo(w * (x + long * 0.4), h * (y - 0.03), w * (x + long * 0.6), h * (y + 0.03), w * (x + long), h * (y - 0.01))
    }
    stroke(wind, 1, ink.line, 0.7)
    yield* feather(press, w * 0.12, h * 0.68, Math.min(w * 0.86, h * 0.62), -48)
    const birds = new Path2D()
    for (const [x, y, s] of [[0.16, 0.12, 9], [0.25, 0.09, 7], [0.31, 0.13, 6], [0.22, 0.16, 5]]) {
      birds.moveTo(w * x - s * u, h * y - s * 0.5 * u)
      birds.quadraticCurveTo(w * x - s * 0.4 * u, h * y - s * 0.6 * u, w * x, h * y)
      birds.quadraticCurveTo(w * x + s * 0.4 * u, h * y - s * 0.6 * u, w * x + s * u, h * y - s * 0.5 * u)
    }
    stroke(birds, 1.4, ink.line)
    return { feathers: [0, 0, w, h * 0.8] }
  },

  *night(press, seed) {
    const { layer, w, h, stroke, fill, ink, ctx } = press
    const u = w / 400
    const [x, y, r] = [w * 0.5, h * 0.36, Math.min(w * 0.3, h * 0.24)]
    const foot = h * 0.74
    const gap = Math.max(1.9, 5.2 * u ** 0.5)
    const door = new Path2D(`M${x - r} ${foot}L${x - r} ${y}A${r} ${r} 0 0 1 ${x + r} ${y}L${x + r} ${foot}Z`)
    yield* layer({ gap, angle: 1.57, paint: (c) => {
        ramp(c, 0, h, 0.03, 0.12, 0.2)
        spot(c, x, y + r, r * 2, r * 2.6, 0.5, 0.8, 0.4)
      } })
    const bricks = new Path2D()
    for (let k = 0; k < 15; k++) {
      const a = Math.PI + (k / 14) * Math.PI
      bricks.moveTo(x + Math.cos(a) * r * 1.05, y + Math.sin(a) * r * 1.05)
      bricks.lineTo(x + Math.cos(a) * r * 1.24, y + Math.sin(a) * r * 1.24)
    }
    const arch = new Path2D(`M${x - r * 1.24} ${foot}L${x - r * 1.24} ${y}A${r * 1.24} ${r * 1.24} 0 0 1 ${x + r * 1.24} ${y}L${x + r * 1.24} ${foot}Z`)
    yield* layer({ shape: arch, gap, edge: 1.2, paint: (c) => ramp(c, y - r, foot, 0.7, 0.4, 0.3) })
    stroke(bricks, 1.2, ink.cut)
    ctx.save()
    ctx.clip(door)
    const moon: Moon = [x + r * 0.2, y + r * 0.12, r * 0.36]
    fill(door, ink.ground)
    yield* cutSky(press, { hour: 23, seed, moon, floor: foot, gap })
    yield* cutMoon(press, ...moon, 0.2)
    const random = seeded(seed)
    for (let i = 0; i < 22; i++) {
      const [sx, sy] = [x + (random() - 0.5) * r * 1.9, y - r + random() * (foot - y + r)]
      const star = starShape(sx, sy, (2.5 + random() * 5) * u ** 0.5)
      if (Math.hypot(sx - moon[0], sy - moon[1]) < moon[2] * 1.3) continue
      stroke(star, 2.4, ink.ground)
      fill(star, ink.leaf)
    }
    ctx.restore()
    stroke(door, 1.3)
    for (let i = 0; i < 7; i++) {
      const top = foot + ((h - foot) * i) / 6
      const half = r * (1.3 + i * 0.32)
      const step = new Path2D()
      step.rect(x - half, top, half * 2, h - top)
      const tread = Math.max(1.8, 3.4 * u ** 0.5)
      yield* layer({ shape: step, rows: Array.from({ length: 60 }, (_, k): Point => [(k + 1.2) * tread, tread]), edge: 1.1, box: [x - half, top, x + half, top + 0.001], paint: (c) => {
        ramp(c, top, top + (h - foot) / 6, 0.5, 0.06)
        spot(c, x, top, r * (1 + i * 0.1), (h - foot) / 7, 1, 0.9)
      } })
    }
    return { sparks: [x - r, y - r, x + r, foot] }
  },

  *house(press, seed) {
    const { w, h, layer, stroke, fill, ink } = press
    const u = w / 400
    const gap = Math.max(1.9, 5.2 * u ** 0.5)
    const random = seeded(seed)
    const moon: Moon = [w * 0.26, h * 0.22, Math.min(w * 0.13, h * 0.11)]
    yield* cutSky(press, { hour: 21, seed, moon, floor: h * 0.74, gap })
    yield* cutMoon(press, ...moon, 0.36)
    for (let i = 0; i < 16; i++) {
      const [x, y, r] = [random() * w, random() * h * 0.42, 2 + random() * 4]
      if (Math.hypot(x - moon[0], y - moon[1]) < moon[2] * 1.3) continue
      const star = starShape(x, y, r * u ** 0.5)
      stroke(star, 2.4, ink.ground)
      fill(star)
    }
    yield* cutHill(press, ridgeOf(seed + 2, h * 0.72, h * 0.12, w * 0.3), [0.3, 0.14, 0.08], { gap, light: 0.3 })
    const hill = (x: number) => h * (0.7 + (x / w - 0.6) ** 2 * 0.5)
    yield* cutHill(press, hill, [0.55, 0.18, 0.05], { gap, light: 0.6, cross: 1 })

    const size = Math.min(w * 0.36, h * 0.27)
    const x = w * 0.6
    const y = h * 0.72
    for (const [at, tall] of [[-0.86, 0.9], [-1.12, 0.62], [0.9, 1.1], [1.16, 0.74]]) {
      pine(press, x + at * size, hill(x + at * size) + 5 * u, tall * size, random)
    }
    const of = (d: string) => placed(d, x, y, size)
    const box: Box = [x - size, y - size * 1.2, x + size, y + size * 0.1]
    const fine = Math.max(1.7, 3.2 * u ** 0.5)
    const parts: [d: string, angle: number, top: number, low: number][] = [
      ['M.2 -.62L.2 -.98L.31 -.98L.31 -.62Z', 0, 0.6, 0.3],
      ['M-.42 0L-.42 -.44L0 -.86L.42 -.44L.42 0Z', 0, 0.3, 0.12],
      ['M-.54 -.36L0 -.92L.54 -.36L.46 -.32L0 -.79L-.46 -.32Z', 1.2, 0.95, 0.6],
    ]
    for (const [d, angle, top, low] of parts) {
      yield* layer({ shape: of(d), gap: fine, angle, edge: 1.2, box, paint: (c) => ramp(c, y - size, y, top, low) })
    }
    for (const d of [
      'M-.3 -.34L-.12 -.34L-.12 -.14L-.3 -.14Z',
      'M.14 -.34L.32 -.34L.32 -.14L.14 -.14Z',
      'M-.07 0L-.07 -.2C-.07 -.3 .07 -.3 .07 -.2L.07 0Z',
      'M.07 -.55A.07 .07 0 1 1 -.07 -.55A.07 .07 0 1 1 .07 -.55Z',
    ]) {
      fill(of(d))
      stroke(of(d), 1, ink.cut)
    }
    stroke(of('M-.21 -.34L-.21 -.14M-.3 -.24L-.12 -.24M.23 -.34L.23 -.14M.14 -.24L.32 -.24'), 1, ink.cut)
    const smoke = of('M.25 -1.02C.1 -1.14 .42 -1.22 .3 -1.38C.2 -1.5 .46 -1.56 .4 -1.74')
    stroke(smoke, 3.4, ink.ground)
    stroke(smoke, 1.1, ink.line)
    const path = of('M-.07 0C-.12 .2 .3 .3 .1 .6C0 .8 -.5 .9 -.6 1.5L.3 1.5C.2 1 .5 .8 .44 .55C.4 .3 .1 .2 .07 0Z')
    yield* layer({ shape: path, gap: fine, edge: 1, paint: (c) => ramp(c, y, h, 0.95, 0.4) })
    return { sparks: [0, h * 0.3, w, h * 0.8] }
  },

  *road(press, seed) {
    const { w, h, layer, stroke, fill, ink } = press
    const u = w / 400
    const gap = Math.max(1.9, 5.2 * u ** 0.5)
    const line = h * 0.52
    const lean = seed % 2 ? 1 : -1
    const moon: Moon = [w * (0.5 + lean * 0.12), h * 0.27, Math.min(w * 0.17, h * 0.13)]
    yield* cutSky(press, { hour: 20, seed, moon, floor: line, gap })
    yield* cutMoon(press, ...moon, 0.6)
    yield* cutHill(press, ridgeOf(seed, line + h * 0.02, h * 0.12, w * 0.3), [0.4, 0.2, 0.1], { gap, light: 0.5 })
    yield* cutHill(press, ridgeOf(seed + 5, line + h * 0.05, h * 0.04, w * 0.5), [0.34, 0.14, 0.05], { gap, light: 0.5 })

    const middle = (t: number) => w * (0.5 + lean * (Math.sin(t ** 0.6 * 6.4) * 0.17 * t ** 0.5 + (1 - t) * 0.12))
    const half = (t: number) => w * (0.004 + 0.26 * t ** 1.7)
    const level = (t: number) => mix(line + h * 0.03, h + 9, t)
    const bends = Array.from({ length: 41 }, (_, i) => i / 40)
    const road = new Path2D()
    for (const t of bends) road.lineTo(middle(t) - half(t), level(t))
    for (const t of bends.toReversed()) road.lineTo(middle(t) + half(t), level(t))
    road.closePath()
    yield* layer({ shape: road, gap, edge: 1.2, paint: (c) => ramp(c, line, h, 0.95, 0.5, 0.24) })
    const marks = new Path2D()
    for (let t = 0.2; t < 1; t *= 1.16) {
      marks.moveTo(middle(t), level(t))
      marks.lineTo(middle(t * 1.06), level(t * 1.06))
    }
    stroke(marks, 2.4 * u ** 0.5, ink.cut)

    for (const [i, t] of [0.1, 0.17, 0.27, 0.42, 0.64].entries()) {
      const side = i % 2 ? 1 : -1
      const tall = h * (0.03 + t * 0.52)
      const [x, y] = [middle(t) + side * (half(t) + w * 0.03 + t * w * 0.05), level(t)]
      const post = placed('M0 0L0 -.92C0 -1.02 .16 -1.02 .2 -.94', x, y, tall)
      post.addPath(placed('M-.03 0L.03 0', x, y, tall))
      if (side > 0) {
        const mirrored = new Path2D()
        mirrored.addPath(post, new DOMMatrix([-1, 0, 0, 1, x * 2, 0]))
        stroke(mirrored, 3.4 * u ** 0.5, ink.ground)
        stroke(mirrored, 1.2 + t, ink.line)
      } else {
        stroke(post, 3.4 * u ** 0.5, ink.ground)
        stroke(post, 1.2 + t, ink.line)
      }
      const [lampX, lampY, lamp] = [x - side * tall * 0.2, y - tall * 0.9, Math.max(1.4, tall * 0.042)]
      fill(circle(lampX, lampY, lamp * 1.6), ink.ground)
      fill(circle(lampX, lampY, lamp))
      stroke(circle(lampX, lampY, lamp * 1.6), 0.8, ink.line)
    }
    return { leaves: [0, 0, w, h * 0.9] }
  },
}
