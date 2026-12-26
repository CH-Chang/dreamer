import { wave } from './shapes'

export interface Ink {
  isDark: boolean
  ground: string
  etch: string
  leaf: string
  line: string
  cut: string
}

export type Box = [left: number, top: number, right: number, bottom: number]
export type Point = [x: number, y: number]
export type Work<Result = void> = Generator<undefined, Result>
export type Tones = CanvasRenderingContext2D

interface Layer {
  paint: (tones: Tones) => void
  shape?: Path2D
  gap?: number
  rows?: Point[]
  angle?: number
  cross?: number
  box?: Box
  warp?: (along: number, across: number) => number
  edge?: number
  colour?: string
  isClear?: boolean
  weight?: number
}

export interface Press {
  ctx: CanvasRenderingContext2D
  w: number
  h: number
  ink: Ink
  layer: (layer: Layer) => Work
  stroke: (path: Path2D, width?: number, colour?: string, alpha?: number) => void
  fill: (path: Path2D, colour?: string, alpha?: number) => void
}

const EDGE = 3
const ROWS_PER_SLICE = 4
const CROSS_FROM = 0.42

export function readInk(): Ink {
  const root = document.documentElement
  const style = getComputedStyle(root)
  const isDark = root.dataset.theme !== 'light'
  const [ground, etch, leaf] = ['ground-950', 'etch', 'leaf'].map((name) => style.getPropertyValue(`--color-${name}`))
  return { isDark, ground, etch, leaf, line: isDark ? leaf : etch, cut: isDark ? ground : etch }
}

// Tones are painted in grey at half size, then cut into lines whose width follows the tone.
export function openPress(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  ink: Ink,
  fade: (x: number, y: number) => number = () => 1,
): Press | null {
  const context = canvas.getContext('2d')
  const buffer = document.createElement('canvas')
  const bufferContext = buffer.getContext('2d', { willReadFrequently: true })
  if (!context || !bufferContext) return null
  const ctx = context
  const tones = bufferContext
  const ratio = Math.min(devicePixelRatio || 1, 2)
  canvas.width = Math.round(w * ratio)
  canvas.height = Math.round(h * ratio)
  canvas.style.width = `${w}px`
  canvas.style.height = `${h}px`
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  ctx.lineCap = ctx.lineJoin = 'round'
  const bufferWidth = (buffer.width = Math.ceil(w / 2))
  const bufferHeight = (buffer.height = Math.ceil(h / 2))
  const step = w < 200 ? 1.25 : 2.5

  function* layer({
    paint,
    shape,
    gap = 5,
    rows,
    angle = 0,
    cross = 0,
    box = [0, 0, w, h],
    warp = () => 0,
    edge = 0,
    colour = ink.etch,
    isClear = false,
    weight = 1,
  }: Layer): Work {
    if (shape && !isClear) {
      ctx.fillStyle = ink.ground
      ctx.fill(shape)
    }
    tones.setTransform(1, 0, 0, 1, 0, 0)
    tones.clearRect(0, 0, bufferWidth, bufferHeight)
    tones.save()
    tones.scale(0.5, 0.5)
    if (shape) tones.clip(shape)
    paint(tones)
    tones.restore()
    const { data } = tones.getImageData(0, 0, bufferWidth, bufferHeight)
    yield

    const inkAt = (x: number, y: number) => {
      if (x < -EDGE || y < -EDGE || x > w + EDGE || y >= h) return 0
      const at = (Math.max(y >> 1, 0) * bufferWidth + Math.min(Math.max(x >> 1, 0), bufferWidth - 1)) * 4
      const tone = data[at] / 255
      return (ink.isDark ? tone : (1 - tone) * 0.74) * (data[at + 3] / 255) * weight
    }

    function* cut(turn: number, floor: number): Work {
      const [left, top, right, bottom] = box
      const centerX = (left + right) / 2
      const centerY = (top + bottom) / 2
      const cos = Math.cos(turn)
      const sin = Math.sin(turn)
      const reach = (Math.abs(cos) * (right - left) + Math.abs(sin) * (bottom - top)) / 2
      const depth = (Math.abs(sin) * (right - left) + Math.abs(cos) * (bottom - top)) / 2
      const lines = rows ?? Array.from({ length: Math.ceil((depth * 2) / gap) + 1 }, (_, k): Point => [k * gap - depth, gap])
      let path = new Path2D()

      for (const [k, [across, wide]] of lines.entries()) {
        let upper: number[] = []
        let lower: number[] = []
        const close = () => {
          if (upper.length > 2) {
            path.moveTo(upper[0], upper[1])
            for (let i = 2; i < upper.length; i += 2) path.lineTo(upper[i], upper[i + 1])
            for (let i = lower.length - 2; i >= 0; i -= 2) path.lineTo(lower[i], lower[i + 1])
            path.closePath()
          }
          upper = []
          lower = []
        }
        for (let u = -reach; u < reach + step; u += step) {
          const v = across + warp(u + centerX, across + centerY) + Math.sin(u * 0.045 + k * 2.4) * wide * 0.07
          const x = centerX + u * cos - v * sin
          const y = centerY + u * sin + v * cos
          const shown = inkAt(x, y) - floor
          const half =
            shown <= 0 ? 0 : shown * wide * 0.43 * fade(x, y) * (0.92 + wave(u / 34 + k * 7.31, k % 19) * 0.16)
          if (half < 0.07) close()
          else {
            upper.push(x + sin * half, y - cos * half)
            lower.push(x - sin * half, y + cos * half)
          }
        }
        close()
        if (k % ROWS_PER_SLICE === ROWS_PER_SLICE - 1 || k === lines.length - 1) {
          ctx.fillStyle = colour
          ctx.fill(path)
          path = new Path2D()
          yield
        }
      }
    }

    yield* cut(angle, 0)
    if (cross) yield* cut(angle + cross, CROSS_FROM)
    if (edge && shape) stroke(shape, edge, colour)
  }

  const stroke: Press['stroke'] = (path, width = 1, colour = ink.etch, alpha = 1) => {
    ctx.globalAlpha = alpha
    ctx.strokeStyle = colour
    ctx.lineWidth = width
    ctx.stroke(path)
    ctx.globalAlpha = 1
  }
  const fill: Press['fill'] = (path, colour = ink.leaf, alpha = 1) => {
    ctx.globalAlpha = alpha
    ctx.fillStyle = colour
    ctx.fill(path)
    ctx.globalAlpha = 1
  }

  return { ctx, w, h, ink, layer, stroke, fill }
}
