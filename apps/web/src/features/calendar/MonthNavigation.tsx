import type { Month } from '../../shared/dates'
import { IconButton } from '../../shared/ui/motion'

interface Props {
  month: Month
  onPrevious: () => void
  onNext: (() => void) | undefined
}

const numerals = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二']

const Arrow = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>
)

export function MonthNavigation({ month: { year, month }, onPrevious, onNext }: Props) {
  return (
    <header data-calm="0.08" className="calendar-month">
      <h1 aria-live="polite">
        <small>{year} 年</small>
        <span key={`${year}-${month}`}>{numerals[month - 1]}月</span>
      </h1>
      <div className="flex gap-1.5">
        <IconButton label="上個月" onClick={onPrevious}>
          <Arrow path="m14.5 6-6 6 6 6" />
        </IconButton>
        <IconButton label="下個月" onClick={onNext} disabled={!onNext}>
          <Arrow path="m9.5 6 6 6-6 6" />
        </IconButton>
      </div>
    </header>
  )
}
