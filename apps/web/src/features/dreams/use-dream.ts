import type { DreamView, DreamPatch } from '@dreamer/core'
import { monthKey, type Month } from '../../shared/dates'
import { useResource } from '../../shared/resource'
import { useAction } from '../../shared/use-action'
import { needsAiGuide } from '../../stores/ai-guide'
import { gateway } from '../../stores/session'
import { forgetDream, rememberDream } from './dream-cache'
import { suggestTitles } from './text-ai'

export function useDream(id: string) {
  const { data: dream, ...resource } = useResource(`dream/${id}`, () => gateway().dreams.get(id))
  return { ...resource, dream, isOwner: dream?.is_mine ?? false }
}

export const useHistory = (id: string | null) =>
  useResource(id && `history/${id}`, () => gateway().dreams.history(id!))

async function updateDream(id: string, patch: DreamPatch) {
  const dream = await gateway().dreams.update(id, patch)
  rememberDream(dream)
  return dream
}

export const useUpdateDream = (id: string) => useAction((patch: DreamPatch) => updateDream(id, patch))

export const useDeleteDream = (dream: DreamView, onDeleted: () => void) =>
  useAction(async () => {
    await gateway().dreams.delete(dream.id)
    forgetDream(dream)
    onDeleted()
  })

export const useNameDream = ({ id, description }: DreamView) =>
  useAction(async () => {
    if (needsAiGuide()) return
    await updateDream(id, { title_candidates: await suggestTitles(description) })
  })

export const useMonthDreams = (month: Month) =>
  useResource(`dreams/${monthKey(month)}`, () => gateway().dreams.listMonth(month.year, month.month))

export const useAllDreams = () => useResource('dreams-all', () => gateway().dreams.listAll())
