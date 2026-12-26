export type SceneMood = 'landing' | 'calendar' | 'explore' | 'feed' | 'dream' | 'quiet'
export type FlightKind = 'public' | 'private'

export interface SceneActor {
  mood: () => void
  theme: () => void
  pulse: (x: number, y: number, strength: number) => void
  dive: (x: number, y: number) => Promise<void>
  fly: (from: DOMRect, kind: FlightKind) => Promise<void>
}

let actor: SceneActor | null = null
let mood: SceneMood = 'quiet'

export const sceneBus = {
  getMood: () => mood,
  setMood(next: SceneMood) {
    if (next === mood) return
    mood = next
    actor?.mood()
  },
  changeTheme() {
    actor?.theme()
  },
  pulse(x = innerWidth / 2, y = innerHeight / 2, strength = 1) {
    actor?.pulse(x, y, strength)
  },
  async dive(x: number, y: number) {
    await actor?.dive(x, y)
  },
  async fly(from: DOMRect, kind: FlightKind) {
    await actor?.fly(from, kind)
  },
  attach(next: SceneActor) {
    actor = next
    return () => {
      if (actor === next) actor = null
    }
  },
}
