import type { Tones } from './press'

export const TAU = Math.PI * 2

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value))
export const mix = (from: number, to: number, share: number) => from + (to - from) * share
export const ease = (t: number) => t * t * (3 - 2 * t)

export const grain = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}

export const wave = (x: number, seed: number) => {
  const i = Math.floor(x)
  return mix(grain(i + seed * 57), grain(i + 1 + seed * 57), ease(x - i))
}

export const grey = (tone: number, alpha = 1) => `rgb(${tone * 255} ${tone * 255} ${tone * 255} / ${alpha})`
export const spot = (c: Tones, x: number, y: number, rx: number, ry: number, tone: number, alpha = 1, core = 0) => {
  c.save()
  c.translate(x, y)
  c.scale(rx, ry)
  const g = c.createRadialGradient(0, 0, core, 0, 0, 1)
  g.addColorStop(0, grey(tone, alpha))
  g.addColorStop(0.5, grey(tone, alpha * 0.42))
  g.addColorStop(1, grey(tone, 0))
  c.fillStyle = g
  c.fillRect(-1, -1, 2, 2)
  c.restore()
}

export const ramp = (c: Tones, y0: number, y1: number, ...tones: number[]) => {
  const g = c.createLinearGradient(0, y0, 0, y1)
  tones.forEach((tone, i) => g.addColorStop(i / (tones.length - 1), grey(tone)))
  c.fillStyle = g
  c.fillRect(-2000, -2000, 6000, 6000)
}

export const circle = (x: number, y: number, r: number) => {
  const path = new Path2D()
  path.arc(x, y, r, 0, TAU)
  return path
}

export const starShape = (x: number, y: number, r: number) => {
  const path = new Path2D()
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8 - TAU / 4
    const d = i % 2 ? r * 0.2 : r
    path.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  path.closePath()
  return path
}

export const placed = (d: string, x: number, y: number, scale = 1, turn = 0) => {
  const path = new Path2D()
  path.addPath(new Path2D(d), new DOMMatrix([1, 0, 0, 1, x, y]).rotate(turn).scale(scale))
  return path
}

export const leafAt = (x: number, y: number, size: number, turn: number) =>
  placed('M0 0C.3 -.32 .75 -.3 1 0C.75 .3 .3 .32 0 0Z', x, y, size, turn)
