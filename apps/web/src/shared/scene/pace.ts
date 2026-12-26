import { damp } from './motion'

const FAST_MS = 12
const IDLE_MS = 30
const AWAKE_MS = 2500
const STRUGGLE_MS = 4000

export const QUALITY = [
  { scale: 1.5, flow: 128, dye: 560, rounds: 14, grains: 1 },
  { scale: 1.1, flow: 96, dye: 400, rounds: 10, grains: 0.8 },
  { scale: 0.8, flow: 72, dye: 280, rounds: 7, grains: 0.55 },
  { scale: 0.55, flow: 56, dye: 200, rounds: 6, grains: 0.35 },
]
const LOWEST = QUALITY.length - 1

// Runs full speed only shortly after input, and lowers the grade once more than a second of frames came late.
export function createPace(first: number) {
  let last = 0
  let awakeUntil = 0
  // Loading the page also makes frames late, so the first ones count less.
  let late = -1
  let struggling = 0

  return {
    grade: first,
    wake: () => {
      awakeUntil = performance.now() + AWAKE_MS
    },
    restart: () => {
      last = performance.now()
    },
    // Seconds since the last drawn frame, or 0 when this one is not due.
    advance(now: number, calm: boolean) {
      const idle = calm || now > awakeUntil || this.grade === LOWEST
      const elapsed = now - last
      if (elapsed < (idle ? IDLE_MS : FAST_MS)) return 0
      last = now
      // Phones that save power stay at 30 frames whatever the grade, so the middle grade accepts that.
      const limit = idle || this.grade > 1 ? 45 : 24
      const counted = Math.min(elapsed, 1000)
      late = damp(late, elapsed > limit ? 1 : 0, 0.8, counted / 1000)
      struggling = this.grade === LOWEST && late > 0.6 ? struggling + counted : 0
      return Math.min(elapsed / 1000, 0.05)
    },
    isExhausted: () => struggling > STRUGGLE_MS,
    stepDown() {
      if (late < 0.6 || this.grade === LOWEST) return false
      this.grade++
      late = 0
      return true
    },
  }
}
