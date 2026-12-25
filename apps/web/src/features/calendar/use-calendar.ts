import type { DreamView } from '@dreamer/core'
import { useMemo } from 'react'
import { monthKey } from '../../shared/dates'
import { useResource } from '../../shared/resource'
import { useCalendarStore } from '../../stores/calendar'
import { gateway } from '../../stores/session'
import { isShown, useMyArtworks } from '../artworks/use-artworks'

export interface CalendarDay {
  dreams: DreamView[]
  hasComic: boolean
  hasVideo: boolean
}

export type CalendarDays = ReadonlyMap<string, CalendarDay>

export function useCalendar() {
  const { month, today, selectedDate, direction, select, move } = useCalendarStore()
  const { data: dreams, error, reload } = useResource(`dreams/${monthKey(month)}`, () =>
    gateway().dreams.listMonth(month.year, month.month),
  )
  const { data: artworks } = useMyArtworks()

  const days = useMemo<CalendarDays>(() => {
    const kinds = new Set(artworks?.filter(isShown).map(({ dream_id, kind }) => `${dream_id} ${kind}`))
    const byDate = new Map<string, CalendarDay>()
    for (const dream of dreams ?? []) {
      const day = byDate.get(dream.date) ?? { dreams: [], hasComic: false, hasVideo: false }
      day.dreams.push(dream)
      day.hasComic ||= kinds.has(`${dream.id} comic`)
      day.hasVideo ||= kinds.has(`${dream.id} video`)
      byDate.set(dream.date, day)
    }
    return byDate
  }, [dreams, artworks])

  return {
    month,
    today,
    selectedDate,
    direction,
    days,
    selectedDreams: days.get(selectedDate)?.dreams ?? [],
    loaded: dreams !== undefined,
    error: dreams ? null : error,
    reload,
    select,
    previousMonth: () => move(-1),
    nextMonth: () => move(1),
  }
}
