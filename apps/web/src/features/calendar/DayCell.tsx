import { phaseOn } from './moon-phase'
import { PhaseMoon } from './PhaseMoon'
import type { CalendarDay } from './use-calendar'

interface Props {
  date: string
  column: number | undefined
  content: CalendarDay | undefined
  today: string
  isSelected: boolean
  onSelect: () => void
}

const MOST_SPARKS = 3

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
      data-dreams={content?.dreams.length}
      aria-label={label}
      aria-pressed={isSelected}
      aria-current={isToday ? 'date' : undefined}
      disabled={date > today && !content}
      tabIndex={isSelected ? 0 : -1}
      onClick={onSelect}
      style={{ gridColumnStart: column }}
      className="day"
    >
      {content ? (
        <PhaseMoon phase={phaseOn(date)}>
          {Array.from({ length: Math.min(content.dreams.length - 1, MOST_SPARKS) }, (_, index) => (
            <circle key={index} className="day-spark" r="1.6" cx={13.5 - index * 1.5} cy={index * 5 - 5} />
          ))}
        </PhaseMoon>
      ) : (
        <svg viewBox="-12 -12 24 24" aria-hidden="true">
          <circle className="day-dot" r="1.2" />
        </svg>
      )}
      {isToday && (
        <svg viewBox="0 0 11 14" aria-hidden="true" className="day-flame">
          <path d="M5 14C1 11.5 2.5 7 5.5 0C7 6 10 11 5 14Z" />
        </svg>
      )}
      <span className="day-number">
        {day}
        {content?.hasComic && <i />}
        {content?.hasVideo && <i data-video />}
      </span>
    </button>
  )
}
