import type { Work } from './press'

const SLICE_MS = 5
const FIRST_SLICE_MS = 14

interface Job {
  work: Work<unknown>
  sliceMs: number
}

const jobs: Job[] = []
const channel = typeof MessageChannel === 'undefined' ? null : new MessageChannel()
let isRunning = false

function drop(job: Job) {
  const at = jobs.indexOf(job)
  if (at >= 0) jobs.splice(at, 1)
}

function advance(job: Job) {
  try {
    if (job.work.next().done) drop(job)
  } catch (error) {
    drop(job)
    reportError(error)
  }
}

function run() {
  const until = performance.now() + (jobs[0]?.sliceMs ?? 0)
  while (jobs.length && !document.hidden && performance.now() < until) advance(jobs[0])
  isRunning = false
  wake()
}

function wake() {
  if (isRunning || !jobs.length || document.hidden) return
  isRunning = true
  channel?.port2.postMessage(null)
}

if (channel) {
  channel.port1.onmessage = run
  document.addEventListener('visibilitychange', wake)
}

export const canDraw = typeof Path2D !== 'undefined' && channel !== null

interface Order {
  isFirst?: boolean
  isUrgent?: boolean
}

// Draws in short slices between frames, and rests while the page is hidden. An urgent job gets longer slices.
export function draw<Result>(
  work: Work<Result>,
  done: (result: Result) => void,
  { isFirst = false, isUrgent = false }: Order = {},
) {
  const job: Job = {
    work: (function* () {
      done(yield* work)
    })(),
    sliceMs: isUrgent ? FIRST_SLICE_MS : SLICE_MS,
  }
  if (isFirst) jobs.unshift(job)
  else jobs.push(job)
  wake()
  return () => drop(job)
}
