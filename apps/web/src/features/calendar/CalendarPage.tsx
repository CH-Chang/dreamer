import type { DreamView } from '@dreamer/core'
import { useRef, useState } from 'react'
import { monthOf, monthKey } from '../../shared/dates'
import { Plate, sceneBus } from '../../shared/engraving'
import { LoadError } from '../../shared/ui/Notice'
import { useReducedMotionSafe } from '../../shared/ui/motion'
import { dreamCover } from '../dreams/dream-cover'
import { SearchBox } from '../search/SearchBox'
import './calendar.css'
import { DayDreams } from './DayDreams'
import { MonthGrid } from './MonthGrid'
import { MonthNavigation } from './MonthNavigation'
import { useCalendar } from './use-calendar'

export default function CalendarPage() {
  const calendar = useCalendar()
  const { month, today, selectedDate, days, selectedDreams, loaded, error, reload, select } = calendar
  const [firstDream] = selectedDreams
  const behavior = useReducedMotionSafe() ? 'auto' : 'smooth'
  const boardRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  // The moon waits for the letter to land before it fills.
  const [held, setHeld] = useState<{ month: typeof month; days: typeof days } | null>(null)
  const nextMonth = monthKey(month) < monthKey(monthOf(new Date())) ? calendar.nextMonth : undefined

  const selectDay = (date: string) => {
    select(date)
    const { top } = panelRef.current!.getBoundingClientRect()
    if (top > innerHeight * 0.62) scrollBy({ top: top - innerHeight * 0.4, behavior })
  }

  const showMoon = ({ date }: DreamView) => {
    const cell = boardRef.current?.querySelector(`[data-date="${date}"]`)
    if (!cell) return
    const { top, bottom, left, width } = cell.getBoundingClientRect()
    const shift = top < 0 || bottom > innerHeight ? top - innerHeight * 0.4 : 0
    if (shift) scrollBy({ top: shift, behavior })
    sceneBus.pulse(left + width / 2, (top + bottom) / 2 - shift, 0.8)
  }

  return (
    <>
      <Plate
        picture={{
          kind: 'sky',
          cover: firstDream && dreamCover(firstDream),
          dreams: calendar.dreamCount,
          date: selectedDate,
        }}
      />
      <div className="calendar max-md:pt-6">
        <section ref={boardRef} aria-label="月曆">
          <MonthNavigation month={month} onPrevious={calendar.previousMonth} onNext={nextMonth} />
          <MonthGrid
            month={month}
            days={held?.month === month ? held.days : days}
            today={today}
            selectedDate={selectedDate}
            loading={!loaded && !error}
            onSelect={selectDay}
            onPrevious={calendar.previousMonth}
            onNext={nextMonth}
          />
        </section>
        <div ref={panelRef} className="day-panel">
          {error ? (
            <LoadError error={error} onRetry={reload} />
          ) : (
            <DayDreams
              key={selectedDate}
              date={selectedDate}
              dreams={selectedDreams}
              loaded={loaded}
              onSending={(sending) => setHeld(sending ? { month, days } : null)}
              onSaved={showMoon}
            />
          )}
          <SearchBox />
        </div>
      </div>
    </>
  )
}
