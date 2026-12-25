import { BAKU_BODY, BAKU_LINES, BAKU_SHADOW, BAKU_VIEW } from './baku'

export const randomPoints = (count: number, size: number) => Float32Array.from({ length: count * size }, Math.random)

// The stride scatters the order, so any first part of the buffer still covers the whole ball.
export function moonPoints(count: number) {
  const points = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const k = (i * 7919) % count
    const y = 1 - (2 * (k + 0.5)) / count
    const radius = Math.sqrt(1 - y * y)
    const angle = k * 2.399963
    points.set([Math.cos(angle) * radius, y, Math.sin(angle) * radius], i * 3)
  }
  return points
}

const PUFFS = [
  [-1.35, 0.35, 0.26], [-1.02, 0.52, 0.36], [-0.62, 0.4, 0.28], [-1.68, 0.24, 0.16],
  [0.42, -0.05, 0.3], [0.86, 0.14, 0.44], [1.36, 0, 0.33], [1.74, -0.12, 0.19], [0.08, -0.14, 0.17],
  [-0.5, -0.62, 0.17], [-0.2, -0.54, 0.24], [0.14, -0.62, 0.18],
]

export function cloudPoints(count: number) {
  const points = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const [x, y, radius] = PUFFS[i % PUFFS.length]
    const angle = Math.random() * Math.PI * 2
    const reach = radius * (Math.random() < 0.6 ? 0.94 + Math.random() * 0.08 : Math.sqrt(Math.random()))
    const up = Math.sin(angle) * reach
    points.set([x + Math.cos(angle) * reach, y + (up < 0 ? up * 0.32 : up), Math.random() - 0.5], i * 3)
  }
  return points
}

export function bakuPoints(count: number) {
  const { width, height } = BAKU_VIEW
  const canvas = Object.assign(document.createElement('canvas'), { width, height })
  const pen = canvas.getContext('2d', { willReadFrequently: true })!
  pen.fillStyle = 'rgb(0 0 0 / 0.35)'
  pen.fill(new Path2D(BAKU_SHADOW.join('')))
  pen.fillStyle = '#000'
  BAKU_BODY.forEach((path) => pen.fill(new Path2D(path)))
  pen.globalCompositeOperation = 'destination-out'
  pen.lineWidth = 6
  pen.lineCap = 'round'
  pen.stroke(new Path2D(BAKU_LINES.join('')))
  const { data } = pen.getImageData(0, 0, width, height)
  const mask = (x: number, y: number) =>
    x < 0 || y < 0 || x >= width || y >= height ? 0 : data[((y | 0) * width + (x | 0)) * 4 + 3] / 255

  const points = new Float32Array(count * 3)
  for (let i = 0; i < count; ) {
    const x = Math.random() * width
    const y = Math.random() * height
    const inner = Math.min(mask(x - 3.5, y), mask(x + 3.5, y), mask(x, y - 3.5), mask(x, y + 3.5))
    if (Math.random() > mask(x, y) * (inner > 0.9 ? 0.4 : 1)) continue
    points.set([(x - width / 2) / 72, (height / 2 - y) / 72, Math.random() - 0.5], i * 3)
    i++
  }
  return points
}
