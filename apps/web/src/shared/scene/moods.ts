import type { SceneMood } from './sceneBus'

export interface MoodState {
  bowlX: number
  bowlY: number
  bowlRx: number
  bowlRy: number
  moonX: number
  moonY: number
  moonR: number
  glow: number
  disc: number
  gather: number
  rim: number
  strength: number
  tallX: number
  tallY: number
  tallSize: number
  shortX: number
  shortY: number
  shortSize: number
}

const unlit = { tallSize: 0, shortSize: 0 }

const landing: MoodState = {
  bowlX: 0.46, bowlY: 0.1, bowlRx: 0.64, bowlRy: 0.36,
  moonX: 0.665, moonY: 0.71, moonR: 0.152, glow: 1, disc: 1, gather: 1, rim: 1, strength: 1,
  tallX: 0.815, tallY: 0.5, tallSize: 0.05, shortX: 0.868, shortY: 0.455, shortSize: 0.036,
}

const calendar: MoodState = {
  bowlX: 0.5, bowlY: 0.5, bowlRx: 2.4, bowlRy: 2.6,
  moonX: 0.02, moonY: 1.25, moonR: 0.1, glow: 0.7, disc: 0, gather: 0, rim: 0, strength: 0.7,
  tallX: 0.026, tallY: 0.13, tallSize: 0.05, shortX: 0.062, shortY: 0.08, shortSize: 0.034,
}

const dream: MoodState = { ...calendar, moonX: 0.72, moonY: 1.3, glow: 0.9, tallX: 0.022, shortX: 0.054 }

const MOODS: Record<SceneMood, MoodState> = {
  landing,
  calendar,
  dream,
  feed: { ...dream, strength: 0.55 },
  explore: { ...calendar, ...unlit, strength: 0.6 },
  quiet: { ...calendar, ...unlit, glow: 0.5, strength: 0.35 },
}

const portraitLanding: MoodState = {
  ...landing,
  bowlX: 0.5, bowlY: 0.18, bowlRx: 0.86, bowlRy: 0.355,
  moonX: 0.265, moonY: 0.815, moonR: 0.078,
  tallX: 0.4, tallY: 0.6, tallSize: 0.032, shortX: 0.4, shortY: 0.6, shortSize: 0,
}

export function moodFor(mood: SceneMood, width: number, height: number): MoodState {
  if (width < height && width < 768) return mood === 'landing' ? portraitLanding : { ...MOODS[mood], ...unlit }
  const base = MOODS[mood]
  return { ...base, moonR: base.moonR * Math.min(Math.max(width / height / 1.25, 0.55), 1) }
}
