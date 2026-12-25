const PAUSE_MS = 140
const TURN_MS = 620
const START_DISTANCE = 10
const NEW_SWIPE_DISTANCE = 40
const NEW_SWIPE_RATIO = 3

// Answers each wheel event with the dreams to move. A gesture lasts until the wheel pauses, or until a fresh swipe
// stands out from the fading inertia, and moves one dream however long it runs.
export function createWheelTurns() {
  let last = { at: -Infinity, size: 0 }
  let turnedAt = -Infinity
  let hasTurned = false
  let distance = 0

  return (delta: number, at: number): -1 | 0 | 1 => {
    const size = Math.abs(delta)
    const isFree = at - turnedAt >= TURN_MS
    const isNewSwipe = isFree && size >= NEW_SWIPE_DISTANCE && size > last.size * NEW_SWIPE_RATIO
    if (at - last.at > PAUSE_MS || isNewSwipe) {
      hasTurned = false
      distance = 0
    }
    last = { at, size }
    distance += delta
    if (hasTurned || !isFree || Math.abs(distance) < START_DISTANCE) return 0
    hasTurned = true
    turnedAt = at
    return distance > 0 ? 1 : -1
  }
}
