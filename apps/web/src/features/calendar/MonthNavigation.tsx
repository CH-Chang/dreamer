import type { Month } from '../../shared/dates'
import { Icon } from '../../shared/motifs'
import { IconButton } from '../../shared/ui/motion'

interface Props {
  month: Month
  onPrevious: () => void
  onNext: (() => void) | undefined
}

const numerals = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二']

export function MonthNavigation({ month: { year, month }, onPrevious, onNext }: Props) {
  return (
    <header className="calendar-month">
      <h1 aria-live="polite">
        <small>{year} 年</small>
        <span key={`${year}-${month}`}>{numerals[month - 1]}月</span>
      </h1>
      <div className="-mr-3 flex">
        <IconButton label="上個月" onClick={onPrevious}>
          <Icon name="prev" />
        </IconButton>
        <IconButton label="下個月" onClick={onNext} disabled={!onNext}>
          <Icon name="next" />
        </IconButton>
      </div>
    </header>
  )
}
