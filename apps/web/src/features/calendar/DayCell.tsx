import type { CSSProperties } from 'react'
import { Moon } from '../../shared/motifs'
import { dayFullness } from './moon-phase'
import type { CalendarDay } from './use-calendar'

interface Props {
  date: string
  column: number | undefined
  content: CalendarDay | undefined
  today: string
  isSelected: boolean
  onSelect: () => void
}

export function DayCell({ date, column, content, today, isSelected, onSelect }: Props) {
  const [, month, day] = date.split('-').map(Number)
  const isToday = date === today
  const label = [
    `${month}月${day}日`,
    isToday && '今天',
    content && `${content.dreams.length} 個夢境`,
    content?.hasComic && '有漫畫',
    content?.hasVideo && '有影片',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <button
      type="button"
      data-date={date}
      aria-label={label}
      aria-pressed={isSelected}
      aria-current={isToday ? 'date' : undefined}
      disabled={date > today && !content}
      tabIndex={isSelected ? 0 : -1}
      onClick={onSelect}
      style={{ gridColumnStart: column, '--k': day } as CSSProperties}
      className="day ink"
    >
      <span className={`orb ${content && !isToday ? 'orb-lit' : ''}`}>
        {isToday && (
          <span className="fire">
            <i />
            <i />
            <i />
          </span>
        )}
        <Moon fill={content ? dayFullness(content.dreams) : 0} orbit={content ? Math.min(content.dreams.length - 1, 3) : 0} />
      </span>
      <span className="day-number">
        {day}
        {content?.hasComic && <i className="bg-accent" />}
        {content?.hasVideo && <i className="bg-calm" />}
      </span>
    </button>
  )
}
