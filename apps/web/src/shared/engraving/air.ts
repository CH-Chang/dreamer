import type { Wick } from './land'
import type { Box, Ink, Point } from './press'
import { clamp, ease, grain, mix, starShape, TAU } from './shapes'
import type { Moon } from './sky'

export interface Living {
  stars?: Point[]
  wick?: Wick
  moon?: Moon
  rings?: Moon
  ripples?: Box
  feathers?: Box
  leaves?: Box
  bubbles?: Box
  sparks?: Box
}

interface Crumb {
  born: number
  from: Point
  to: Point
  size: number
}

export const CRUMB_MS = 1500
const SHOOTING_MS = 1300

const FEATHER = 'M-14 5C-6 1 4 -2 15 -5C8 4 -2 7 -10 5M-10 3.5C0 1 8 -1 15 -5M-3 1L-1 6M2 -1L4 4M-5 2L-4 -1M1 -.5L3 -3'
const LEAF = 'M-8 0C-4 -5 4 -5 8 0C4 5 -4 5 -8 0M-10 0H8M-3 0L0 -3M-1 0L2 3'

const flameShape = (x: number, y: number, r: number, sway: number) =>
  new Path2D(
    `M${x} ${y}C${x - r * 1.1} ${y - r * 0.5} ${x - r * 0.7 + sway * 0.4} ${y - r * 1.9} ${x + sway} ${y - r * 3.5}C${x + r * 0.6 + sway * 0.6} ${y - r * 2} ${x + r * 1.1} ${y - r * 0.6} ${x} ${y}Z`,
  )

// Everything that moves over a finished print.
export function openAir(canvas: HTMLCanvasElement, w: number, h: number, ink: Ink, living: Living) {
  const context = canvas.getContext('2d')
  if (!context) return null
  const c = context
  const ratio = Math.min(devicePixelRatio || 1, 2)
  canvas.width = w * ratio
  canvas.height = h * ratio
  canvas.style.width = `${w}px`
  canvas.style.height = `${h}px`
  const falling = living.feathers ?? living.leaves
  const fallingShape = new Path2D(living.feathers ? FEATHER : LEAF)
  let crumbs: Crumb[] = []
  let shooting: { born: number; from: Point } | null = null
  let nextShooting = performance.now() + 25_000 + Math.random() * 40_000

  function flame([x, y, r]: Wick, t: number) {
    const sway = Math.sin(t * 2.1) * r * 0.2 + Math.sin(t * 5.3) * r * 0.08
    const shape = flameShape(x, y, r * (1 + Math.sin(t * 3.7) * 0.03), sway)
    c.fill(shape)
    c.lineWidth = 0.8
    c.stroke(shape)
  }

  function twinkle(stars: Point[], t: number) {
    for (const [i, [x, y]] of stars.entries()) {
      const glint = Math.sin(t * 0.7 + i * 2.6) ** 12
      if (glint < 0.05) continue
      c.globalAlpha = glint
      c.fill(starShape(x, y, 4 + glint * 5))
    }
  }

  function ripple([left, top, right, bottom]: Box, t: number) {
    c.lineWidth = 1
    for (let i = 0; i < 4; i++) {
      const turn = t / 6.5 + i * 0.25
      const place = Math.floor(turn) * 4 + i
      const depth = grain(place + 0.3)
      for (const lag of [0, 0.14]) {
        const life = (turn % 1) - lag
        if (life < 0) continue
        const r = (8 + ease(life) * 60) * (0.4 + depth * 0.7)
        c.globalAlpha = Math.sin(life * Math.PI) * 0.8
        c.beginPath()
        c.ellipse(mix(left, right, grain(place)), mix(top, bottom, depth), r, r * 0.2, 0, 0, TAU)
        c.stroke()
      }
    }
  }

  function ring([x, y, r]: Moon, t: number) {
    c.lineWidth = 1
    for (let i = 0; i < 3; i++) {
      const age = (t / 10 + i / 3) % 1
      c.globalAlpha = Math.sin(age * Math.PI) * 0.8
      c.beginPath()
      c.ellipse(x, y, r * (0.8 + age * 0.7), r * (0.1 + age * 0.22), 0, 0.35, Math.PI - 0.35)
      c.stroke()
    }
  }

  function fall([left, top, right, bottom]: Box, t: number) {
    const isFeather = Boolean(living.feathers)
    const many = isFeather ? 3 : 6
    for (let i = 0; i < many; i++) {
      const turn = t / (isFeather ? 17 : 13) + i / many
      const age = turn % 1
      const place = Math.floor(turn) * many + i
      const size = (isFeather ? 1 : 0.7) * (0.8 + grain(place) * 0.7)
      c.save()
      c.translate(
        mix(left, right, grain(place + 0.7)) + Math.sin(age * 9 + i) * 34 - age * 40,
        mix(top - 20, bottom, age),
      )
      c.rotate(Math.cos(age * 9 + i) * 0.7 + i)
      c.scale(size, size * (isFeather ? 1 : 0.4 + 0.6 * Math.abs(Math.sin(age * 12 + i))))
      c.globalAlpha = Math.min(1, age * 8, (1 - age) * 6)
      c.fillStyle = i % 2 ? ink.leaf : ink.ground
      c.fill(fallingShape)
      c.lineWidth = 0.9 / size
      c.stroke(fallingShape)
      c.restore()
    }
  }

  function bubble([left, top, right, bottom]: Box, t: number) {
    c.lineWidth = 0.9
    for (let i = 0; i < 9; i++) {
      const age = (t / 12 + i / 9) % 1
      const x = mix(left, right, 0.12 + grain(i) * 0.8) + Math.sin(age * 14 + i) * 5
      c.globalAlpha = Math.sin(age * Math.PI) * 0.8
      c.beginPath()
      c.arc(x, mix(bottom, top, age), 1.5 + grain(i + 9) * 3, 0, TAU)
      c.stroke()
    }
  }

  function spark([left, top, right, bottom]: Box, t: number) {
    for (let i = 0; i < 5; i++) {
      const age = (t / 11 + i / 5) % 1
      const x = mix(left, right, grain(i + 2)) + Math.sin(age * 5 + i) * 16
      c.globalAlpha = Math.sin(age * Math.PI) * 0.9
      c.fill(starShape(x, mix(bottom, top, age * 0.6 + grain(i) * 0.3), 3 + grain(i) * 2.4))
    }
  }

  function crumble(time: number) {
    crumbs = crumbs.filter(({ born }) => time - born < CRUMB_MS)
    for (const { born, from, to, size } of crumbs) {
      const age = clamp((time - born) / CRUMB_MS)
      if (time < born) continue
      const go = ease(age)
      const y = mix(from[1], to[1], go) - Math.sin(go * Math.PI) * 30
      c.globalAlpha = Math.min(1, (1 - age) * 3)
      c.fill(starShape(mix(from[0], to[0], go), y, size * (1 - go * 0.4)))
    }
  }

  function shoot(time: number) {
    if (time > nextShooting) {
      shooting = { born: time, from: [w * (0.15 + Math.random() * 0.4), h * (0.05 + Math.random() * 0.16)] }
      nextShooting = time + 40_000 + Math.random() * 50_000
    }
    if (!shooting) return
    const age = (time - shooting.born) / SHOOTING_MS
    if (age > 1) {
      shooting = null
      return
    }
    const go = 1 - (1 - age) ** 3
    const tail = Math.sin(age * Math.PI)
    const [x, y] = [shooting.from[0] + go * w * 0.42, shooting.from[1] + go * h * 0.17]
    const [endX, endY] = [x - tail * w * 0.24, y - tail * h * 0.097]
    const trail = c.createLinearGradient(endX, endY, x, y)
    trail.addColorStop(0, 'transparent')
    trail.addColorStop(1, ink.leaf)
    c.globalAlpha = tail
    c.strokeStyle = trail
    c.lineWidth = 1.8
    c.beginPath()
    c.moveTo(endX, endY)
    c.lineTo(x, y)
    c.stroke()
    c.fill(starShape(x, y, 9))
  }

  return {
    drawStill() {
      this.reset()
      if (living.wick) flame(living.wick, 0)
    },
    reset() {
      c.setTransform(ratio, 0, 0, ratio, 0, 0)
      c.clearRect(0, 0, w, h)
      c.globalAlpha = 1
      c.strokeStyle = ink.line
      c.fillStyle = ink.leaf
    },
    draw(time: number) {
      const t = time / 1000
      this.reset()
      if (living.wick) flame(living.wick, t)
      if (living.stars) twinkle(living.stars, t)
      if (living.ripples) ripple(living.ripples, t)
      if (living.rings) ring(living.rings, t)
      if (falling) fall(falling, t)
      c.fillStyle = ink.leaf
      if (living.bubbles) bubble(living.bubbles, t)
      if (living.sparks) spark(living.sparks, t)
      if (crumbs.length) crumble(time)
      if (living.moon) shoot(time)
    },
    scatter(from: Point, many: number, aim: () => Point) {
      const born = performance.now()
      for (let i = 0; i < many; i++) crumbs.push({ born: born + i * 60, from, to: aim(), size: 4 + Math.random() * 5 })
    },
  }
}

export type Air = NonNullable<ReturnType<typeof openAir>>
