import type { DreamView } from '@dreamer/core'
import { messageOf } from '../../shared/errors'
import { changeDraft, draftKey, dropDraft, emptyDraft, setProgress, useDrafts, type Draft } from '../../stores/drafts'
import { gateway, useSession, viewerId } from '../../stores/session'
import { rememberDream } from './dream-cache'
import { suggestTitlesQuietly } from './text-ai'

export async function saveDraft(date: string): Promise<DreamView | null> {
  const { user } = useSession.getState()
  if (!user) return null
  const key = draftKey(user.id, date)
  const { drafts, progress } = useDrafts.getState()
  const { description, kind, tags, visibility } = { ...emptyDraft, ...drafts[key] }
  const text = description.trim()
  if (!text || progress[key]?.saving) return null

  setProgress(key, { saving: true, error: null })
  try {
    const title_candidates = await suggestTitlesQuietly(text)
    if (viewerId() !== user.id) {
      setProgress(key, { saving: false, error: null })
      return null
    }
    const dream = await gateway().dreams.create({
      date,
      description: text,
      kind,
      tags,
      visibility: visibility ?? user.default_visibility,
      title_candidates,
    })
    dropDraft(key)
    if (viewerId() === user.id) rememberDream(dream)
    return dream
  } catch (error) {
    setProgress(key, { saving: false, error: messageOf(error) })
    return null
  }
}

export function useDreamDraft(date: string) {
  const user = useSession((state) => state.user)
  const key = draftKey(user?.id ?? '', date)
  const draft = { ...emptyDraft, ...useDrafts((state) => state.drafts[key]) }
  const progress = useDrafts((state) => state.progress[key])

  return {
    ...draft,
    visibility: draft.visibility ?? user?.default_visibility ?? 'public',
    saving: progress?.saving ?? false,
    error: progress?.error ?? null,
    isEmpty: draft.description.trim() === '',
    change: (fields: Partial<Draft>) => changeDraft(key, () => fields),
    append: (text: string) => changeDraft(key, ({ description }) => ({ description: description + text })),
    save: () => saveDraft(date),
  }
}
