import type { DreamKind, Visibility } from '@dreamer/core'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export interface Draft {
  description: string
  kind: DreamKind
  tags: string[]
  // Null until chosen, so the person's default applies.
  visibility: Visibility | null
}

export interface SaveProgress {
  saving: boolean
  error: string | null
}

interface DraftsState {
  drafts: Record<string, Draft>
  progress: Record<string, SaveProgress>
}

export const emptyDraft: Draft = { description: '', kind: 'night', tags: [], visibility: null }

export const draftKey = (userId: string, date: string) => `${userId}|${date}`

export const useDrafts = create<DraftsState>()(
  persist((): DraftsState => ({ drafts: {}, progress: {} }), {
    name: 'dreamer_drafts',
    partialize: ({ drafts }) => ({ drafts }),
  }),
)

const without = <T>(record: Record<string, T>, key: string) => {
  const { [key]: _removed, ...rest } = record
  return rest
}

export const changeDraft = (key: string, change: (draft: Draft) => Partial<Draft>) =>
  useDrafts.setState(({ drafts }) => {
    const draft = { ...emptyDraft, ...drafts[key] }
    return { drafts: { ...drafts, [key]: { ...draft, ...change(draft) } } }
  })

export const setProgress = (key: string, progress: SaveProgress) =>
  useDrafts.setState((state) => ({ progress: { ...state.progress, [key]: progress } }))

export const dropDraft = (key: string) =>
  useDrafts.setState(({ drafts, progress }) => ({ drafts: without(drafts, key), progress: without(progress, key) }))

export const clearDrafts = (userId: string) =>
  useDrafts.setState(({ drafts }) => ({
    drafts: Object.fromEntries(Object.entries(drafts).filter(([key]) => !key.startsWith(`${userId}|`))),
    progress: {},
  }))
