const MIN_RATIO = 0.5
const MAX_RATIO = 1.6

export const frameRatio = (ratio: number) => Math.min(Math.max(ratio, MIN_RATIO), MAX_RATIO)
