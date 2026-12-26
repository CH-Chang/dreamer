import type { DreamView } from '@dreamer/core'
import { useMemo } from 'react'
import { useCalendarStore } from '../../stores/calendar'
import { isShown, useMyArtworks } from '../artworks/use-artworks'
import { useMonthDreams } from '../dreams/use-dream'

export interface CalendarDay {
  dreams: DreamView[]
  hasComic: boolean
  hasVideo: boolean
}

export type CalendarDays = ReadonlyMap<string, CalendarDay>

export function useCalendar() {
  const { month, today, selectedDate, direction, select, move } = useCalendarStore()
  const { data: dreams, error, reload } = useMonthDreams(month)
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
    dreamCount: dreams?.length,
    loaded: dreams !== undefined,
    error: dreams ? null : error,
    reload,
    select,
    previousMonth: () => move(-1),
    nextMonth: () => move(1),
  }
}
