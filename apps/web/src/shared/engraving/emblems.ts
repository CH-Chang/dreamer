import type { Living } from './air'
import { candle, cutHill } from './land'
import { litPath } from './moon'
import type { Press, Work } from './press'
import { circle, clamp, grey, placed, ramp, spot, TAU } from './shapes'

export function* cutKey(press: Press, isLit: boolean): Work<Living> {
  const { layer, w, h, stroke, fill, ink } = press
  const low = h < 420
  const size = low ? h * 0.92 : Math.min(h * 0.66, w * 1.1)
  const [x, y] = [w / 2, h * (low ? 0.47 : 0.45)]
  const ring = low ? h * 0.37 : Math.min(size * 0.46, w * 0.4)
  yield* layer({
    gap: 5.5,
    warp: (u, v) => Math.sin(u * 0.012 + v * 0.01) * 3,
    paint: (c) => {
      ramp(c, 0, h, ...(ink.isDark ? [0.08, 0.14, 0.06] : [0.42, 0.5, 0.42]))
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * TAU
        c.fillStyle = grey(1, (i % 2 ? 0.2 : 0.06) * (isLit ? 1.6 : 0.7))
        c.beginPath()
        c.moveTo(x, y)
        c.lineTo(x + Math.cos(a - 0.05) * h, y + Math.sin(a - 0.05) * h)
        c.lineTo(x + Math.cos(a + 0.05) * h, y + Math.sin(a + 0.05) * h)
        c.fill()
      }
      spot(c, x, y, ring * 1.7, ring * 1.7, isLit ? 0.95 : 0.5, 0.75)
    },
  })
  const face = circle(x, y, ring)
  yield* layer({ shape: face, gap: 4.4, angle: 0.7, box: [x - ring, y - ring, x + ring, y + ring], paint: (c) => {
      ramp(c, y - ring, y + ring, ...(ink.isDark ? [0.05, 0.04] : [0.8, 0.66]))
      spot(c, x, y, ring, ring, ink.isDark ? (isLit ? 0.4 : 0.16) : 0.95, 0.8)
    } })
  const ticks = new Path2D()
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * TAU
    const deep = i % 10 ? (i % 5 ? 0.965 : 0.94) : 0.9
    ticks.moveTo(x + Math.cos(a) * ring * 0.995, y + Math.sin(a) * ring * 0.995)
    ticks.lineTo(x + Math.cos(a) * ring * deep, y + Math.sin(a) * ring * deep)
  }
  const colour = ink.line
  stroke(face, 1.4, colour)
  stroke(circle(x, y, ring * 0.89), 0.8, colour)
  stroke(ticks, 0.8, colour, 0.8)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + TAU / 24
    const [px, py] = [x + Math.cos(a) * ring * 0.79, y + Math.sin(a) * ring * 0.79]
    const r = ring * 0.052
    fill(circle(px, py, r), ink.ground)
    fill(placed(litPath((i + 0.5) / 12, r), px, py), ink.leaf)
    stroke(circle(px, py, r), 0.8, colour)
  }
  stroke(circle(x, y, ring * 0.69), 0.8, colour, 0.7)
  const k = (ring * 2.5) / 300
  const place = new DOMMatrix([1, 0, 0, 1, x, y]).rotate(24).scale(k).translate(0, -150)
  const of = (d: string) => {
    const path = new Path2D()
    path.addPath(new Path2D(d), place)
    return path
  }
  const parts = [
    'M-7 92L7 92L6 280C6 288 -6 288 -6 280Z',
    'M5 232L40 232L40 243L30 243L30 252L42 252L42 268L28 268L28 260L18 260L18 270L5 270Z',
    'M-12 92C-12 86 12 86 12 92L12 98C12 104 -12 104 -12 98ZM-10 112C-10 108 10 108 10 112L10 116C10 120 -10 120 -10 116ZM-10 218C-10 214 10 214 10 218L10 222C10 226 -10 226 -10 222Z',
    'M22 6C-14 -4 -46 20 -46 52C-46 84 -14 100 22 88C-4 82 -18 68 -18 48C-18 28 -4 12 22 6Z',
  ]
  for (const d of parts) {
    yield* layer({ shape: of(d), gap: Math.max(1.8, 2.6 * k), angle: 1.99, edge: 1.4, colour, box: [x - ring * 1.3, y - ring * 1.4, x + ring * 1.3, y + ring * 1.4], paint: (c) => {
      ramp(c, y - ring, y + ring, 0.95, 0.6)
      c.setTransform(new DOMMatrix([0.5, 0, 0, 0.5, 0, 0]).multiply(place))
      c.fillStyle = grey(0.1, 0.75)
      c.fillRect(1, 60, 60, 260)
      spot(c, -40, 70, 24, 50, 0.15, 0.9)
    } })
  }
  fill(of('M30 47C22 45 20 43 18 35C16 43 14 45 6 47C14 49 16 51 18 59C20 51 22 49 30 47Z'), ink.leaf)
  stroke(of('M30 47C22 45 20 43 18 35C16 43 14 45 6 47C14 49 16 51 18 59C20 51 22 49 30 47Z'), 1, colour)
  return { stars: [[x - ring * 0.55, y + ring * 0.4], [x + ring * 0.6, y - ring * 0.2], [x - ring * 0.4, y - ring * 0.56]] }
}

export const blankFade = (x: number, y: number) => clamp(1.5 - Math.hypot((x - 80) / 74, (y - 70) / 60) * 1.4)

export function* cutBlank(press: Press): Work {
  const { layer, stroke, ink } = press
  yield* layer({ gap: 3.6, paint: (c) => {
      ramp(c, 0, 132, 0.1, 0.2, 0.1)
      spot(c, 80, 40, 50, 46, 0.55, 0.7)
    }, warp: (u) => Math.sin(u * 0.04) * 2 })
  yield* cutHill(press, () => 108, [0.4, 0.1], { gap: 3, edge: 0 })
  const [x, y] = yield* candle(press, 80, 112, 44, false)
  const smoke = new Path2D(`M${x} ${y}C${x - 12} ${y - 14} ${x + 14} ${y - 22} ${x + 2} ${y - 38}C${x - 5} ${y - 48} ${x + 5} ${y - 54} ${x + 3} ${y - 62}`)
  stroke(smoke, 3, ink.ground)
  stroke(smoke, 1, ink.line)
}
