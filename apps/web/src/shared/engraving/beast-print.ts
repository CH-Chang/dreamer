import type { Box, Point, Press, Work } from './press'
import { circle, clamp, grey, placed, ramp, spot, starShape, TAU } from './shapes'
import { TAPIR, TAPIR_LINES, TAPIR_STARS } from './tapir'

const WIDE = 330
const TALL = 222

export const BEAST_RATIO = 0.74

export function* cutBeast(press: Press, dreams: number): Work {
  const { layer, stroke, fill, ink, w, h } = press
  const k = w / WIDE
  const lift = h - TALL * k
  const of = (d: string) => placed(d, 0, lift, k)
  const at = ([x, y]: number[]): Point => [x * k, y * k + lift]
  const gap = Math.max(1.9, 4.4 * k)
  const box: Box = [0, 0, w, h]

  yield* layer({ shape: of(TAPIR.far), gap, angle: 0.2, edge: 1, box, paint: (c) => ramp(c, 0, h, 0.16, 0.05) })
  yield* layer({ shape: of(TAPIR.tail), gap, angle: 1.2, edge: 1, box, paint: (c) => ramp(c, 0, h, 0.7, 0.3) })
  yield* layer({
    shape: of(TAPIR.body),
    gap,
    angle: -1.05,
    cross: 0.9,
    edge: 1.3,
    box,
    warp: (u) => Math.sin((u / w) * Math.PI) * w * 0.07,
    paint: (c) => {
      const blob = (x: number, y: number, rx: number, ry: number, tone: number, alpha: number) =>
        spot(c, ...at([x, y]), rx * k, ry * k, tone, alpha)
      ramp(c, lift, h, 0.34, 0.2, 0.08)
      c.save()
      c.beginPath()
      c.ellipse(...at([112, 112]), 68 * k, 74 * k, 0.15, 0, TAU)
      c.clip()
      c.fillStyle = grey(0.86)
      c.fillRect(0, 0, w, h)
      blob(110, 176, 90, 62, 0.12, 0.95)
      blob(48, 130, 30, 70, 0.3, 0.8)
      c.restore()
      blob(228, 68, 40, 22, 0.95, 0.8)
      blob(190, 80, 34, 26, 0.6, 0.6)
      blob(276, 100, 26, 16, 0.85, 0.8)
      blob(238, 128, 44, 16, 0.02, 0.9)
      blob(196, 190, 9, 40, 0.6, 0.8)
      blob(98, 192, 12, 36, 0.62, 0.7)
    },
  })
  yield* layer({
    shape: of(TAPIR.ear),
    gap,
    angle: 1.1,
    edge: 1.2,
    box,
    paint: (c) => {
      ramp(c, lift, lift + 80 * k, 0.8, 0.15)
      spot(c, ...at([203, 48]), 8 * k, 18 * k, 0.02, 0.9)
    },
  })
  for (const line of TAPIR_LINES) {
    stroke(of(line), 3.2 * k + 0.6, ink.ground, 0.85)
    stroke(of(line), 1 + k * 0.4)
  }
  const eye = of(TAPIR.eye)
  fill(eye)
  stroke(eye, 1.1, ink.cut)
  fill(circle(...at([242, 87]), 2.7 * k), ink.cut)

  const stars = TAPIR_STARS.slice(0, clamp(Math.ceil(Math.log2(dreams + 1)), 1, TAPIR_STARS.length)).map(at)
  const chain = new Path2D()
  for (const star of stars) chain.lineTo(...star)
  stroke(chain, 0.9, ink.cut, 0.8)
  for (const [x, y] of stars) {
    fill(circle(x, y, 6.5 * k), ink.ground)
    fill(starShape(x, y, 8 * k), ink.line)
  }
}
