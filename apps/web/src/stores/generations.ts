import type { ArtworkView } from '@dreamer/core'
import { create } from 'zustand'

export type GenerationPhase = 'working' | 'saving' | 'blocked' | 'unsaved' | 'failed'

export interface Generation {
  artwork: ArtworkView
  phase: GenerationPhase
  message: string
  // True while closing the page would lose the result.
  atRisk: boolean
}

export const useGenerations = create<Record<string, Generation>>()(() => ({}))

// The video that was saved last, until the person has seen the news.
export const useFinishedVideo = create<{ artwork: ArtworkView | null }>()(() => ({ artwork: null }))

export const hasWorkAtRisk = () => Object.values(useGenerations.getState()).some(({ atRisk }) => atRisk)

const warnBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault()

useGenerations.subscribe(() => {
  if (hasWorkAtRisk()) window.addEventListener('beforeunload', warnBeforeLeaving)
  else window.removeEventListener('beforeunload', warnBeforeLeaving)
})
