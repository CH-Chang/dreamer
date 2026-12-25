import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import { daysInMonth, firstWeekday, isoDate, monthKey, type Month } from '../../shared/dates'
import { MoonWheel } from '../../shared/motifs'
import { DayCell } from './DayCell'
import type { CalendarDays } from './use-calendar'

interface Props {
  month: Month
  days: CalendarDays
  today: string
  selectedDate: string
  loading: boolean
  onSelect: (date: string) => void
  onPrevious: () => void
  onNext: (() => void) | undefined
}

const weekdays = ['日', '一', '二', '三', '四', '五', '六']
const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
const SWIPE_DISTANCE = 48

export function MonthGrid({ month, days, today, selectedDate, loading, onSelect, onPrevious, onNext }: Props) {
  const gridRef = useRef<HTMLDivElement>(null)
  const movedByKey = useRef(false)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const key = monthKey(month)

  useEffect(() => {
    if (!movedByKey.current) return
    movedByKey.current = false
    gridRef.current!.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus()
  }, [key])

  const handleKeyDown = (event: KeyboardEvent) => {
    const move = { PageUp: onPrevious, PageDown: onNext }[event.key]
    if (move) {
      movedByKey.current = true
      move()
    } else if (event.key in steps) {
      const day = Number((event.target as HTMLElement).dataset.date?.slice(-2)) + steps[event.key]
      gridRef.current!.querySelector<HTMLElement>(`[data-date="${isoDate(month, day)}"]:enabled`)?.focus()
    } else {
      return
    }
    event.preventDefault()
  }

  const startSwipe = ({ pointerType, clientX, clientY }: PointerEvent) => {
    swipe.current = pointerType === 'mouse' ? null : { x: clientX, y: clientY }
  }

  const endSwipe = ({ clientX, clientY }: PointerEvent) => {
    if (!swipe.current) return
    const across = clientX - swipe.current.x
    const down = clientY - swipe.current.y
    swipe.current = null
    if (Math.abs(across) < SWIPE_DISTANCE || Math.abs(across) < Math.abs(down) * 1.5) return
    if (across > 0) onPrevious()
    else onNext?.()
  }

  return (
    <div
      data-circle="0.66"
      data-calm="0.1"
      className="month-grid"
      onPointerDown={startSwipe}
      onPointerUp={endSwipe}
      onPointerCancel={() => {
        swipe.current = null
      }}
    >
      <MoonWheel className="calendar-wheel" />
      <div aria-hidden="true" className="weekdays">
        {weekdays.map((weekday) => (
          <span key={weekday}>{weekday}</span>
        ))}
      </div>
      <div key={key} ref={gridRef} aria-busy={loading} onKeyDown={handleKeyDown} className="days">
        {Array.from({ length: daysInMonth(month) }, (_, index) => {
          const date = isoDate(month, index + 1)
          return (
            <DayCell
              key={date}
              date={date}
              column={index ? undefined : firstWeekday(month) + 1}
              content={days.get(date)}
              today={today}
              isSelected={date === selectedDate}
              onSelect={() => onSelect(date)}
            />
          )
        })}
      </div>
    </div>
  )
}
