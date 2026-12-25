import type { ArtworkView } from '@dreamer/core'
import type { Generation } from '../../stores/generations'
import { isWatchable } from './generation'

export type State = 'busy' | 'blocked' | 'unsaved' | 'interrupted' | 'failed'

export function stateOf(artwork: ArtworkView, generation: Generation | undefined): State {
  if (generation?.phase === 'blocked' || generation?.phase === 'unsaved') return generation.phase
  if (artwork.status !== 'generating' || generation?.phase === 'failed') return 'failed'
  return generation || isWatchable(artwork) ? 'busy' : 'interrupted'
}
