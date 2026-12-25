export const clamp = (value: number, low = 0, high = 1) => Math.min(Math.max(value, low), high)

export const damp = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt)

export const smoothstep = (low: number, high: number, value: number) => {
  const t = clamp((value - low) / (high - low))
  return t * t * (3 - 2 * t)
}
