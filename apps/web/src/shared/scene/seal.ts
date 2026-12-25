import { sigils } from '../motifs/sigils'

const TAU = Math.PI * 2
const marks = Object.values(sigils)

const phasePath = (lit: number) =>
  `M0 -17A17 17 0 0 1 0 17A${Math.abs(1 - 2 * lit) * 17} 17 0 0 ${lit < 0.5 ? 0 : 1} 0 -17Z`

// Red holds the outer rings and marks, green the inner drawing.
export function drawSeal(size: number) {
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size })
  const pen = canvas.getContext('2d')!
  pen.translate(size / 2, size / 2)
  pen.scale(size / 2, size / 2)
  pen.lineCap = pen.lineJoin = 'round'

  const ring = (reach: number, width: number, x = 0, y = 0) => {
    pen.lineWidth = width
    pen.beginPath()
    pen.arc(x, y, reach, 0, TAU)
    pen.stroke()
  }
  const dot = (angle: number, reach: number, radius: number) => {
    pen.beginPath()
    pen.arc(Math.cos(angle) * reach, Math.sin(angle) * reach, radius, 0, TAU)
    pen.fill()
  }
  const ray = (angle: number, from: number, to: number, width: number) => {
    pen.lineWidth = width
    pen.beginPath()
    pen.moveTo(Math.cos(angle) * from, Math.sin(angle) * from)
    pen.lineTo(Math.cos(angle) * to, Math.sin(angle) * to)
    pen.stroke()
  }
  const handRing = (reach: number, width: number) => {
    const phase = Math.random() * TAU
    const wobble = (a: number) => reach + 0.0022 * Math.sin(a * 5 + phase) + 0.0016 * Math.sin(a * 13 + phase * 2)
    for (let i = 0; i < 180; i++) {
      const a = (i / 180) * TAU
      const b = a + 0.037
      pen.lineWidth = width * (0.6 + 0.6 * Math.abs(Math.sin(a * 2.5 + phase)))
      pen.beginPath()
      pen.moveTo(Math.cos(a) * wobble(a), Math.sin(a) * wobble(a))
      pen.lineTo(Math.cos(b) * wobble(b), Math.sin(b) * wobble(b))
      pen.stroke()
    }
  }

  pen.strokeStyle = pen.fillStyle = '#f00'
  handRing(0.985, 0.0026)
  handRing(0.972, 0.0013)
  handRing(0.845, 0.0022)
  handRing(0.832, 0.0011)
  for (let i = 0; i < 180; i++) ray((i / 180) * TAU, 0.972, i % 5 ? 0.962 : 0.948, 0.0014)
  for (let i = 0; i < 48; i++) dot((i / 48) * TAU, 0.818, i % 4 ? 0.0022 : 0.005)
  for (let i = 0; i < 16; i++) {
    pen.save()
    pen.rotate((i / 16) * TAU)
    pen.translate(0, -0.89)
    if (i % 2) {
      ring(0.026, 0.002)
      const k = ((i - 1) / 16 + 0.06) % 1
      pen.scale(0.0015, 0.0015)
      pen.fill(new Path2D(phasePath(k < 0.5 ? k * 2 : 2 - k * 2)))
    } else {
      pen.scale(0.0029, 0.0029)
      pen.translate(-12, -12)
      pen.lineWidth = 0.85
      pen.stroke(new Path2D(marks[(i / 2) % marks.length]))
    }
    pen.restore()
  }

  pen.strokeStyle = pen.fillStyle = '#0f0'
  handRing(0.6, 0.0022)
  handRing(0.588, 0.0011)
  handRing(0.24, 0.002)
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * TAU + 0.2
    ring(0.18, 0.0016, Math.cos(angle) * 0.42, Math.sin(angle) * 0.42)
    ray(angle + 0.35, 0.6, 0.832, 0.0016)
    dot(angle + 0.35, 0.72, 0.007)
  }
  return canvas
}
