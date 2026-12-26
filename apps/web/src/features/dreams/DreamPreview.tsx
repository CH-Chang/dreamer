import type { DreamView } from '@dreamer/core'
import { Link } from 'react-router-dom'
import { Cover } from '../../shared/engraving'
import { TagChips } from '../categories/TagChips'
import './compose.css'
import { dreamCover } from './dream-cover'
import { summaryOf } from './dream-options'

export function DreamPreview({ dream, showDate = false }: { dream: DreamView; showDate?: boolean }) {
  return (
    <Link to={`/dream/${dream.id}`} className="dream-preview">
      <Cover kind={dreamCover(dream)} seed={dream.id} />
      <span className="grid min-w-0">
        <small>
          {showDate && `${dream.date} · `}
          {summaryOf(dream)}
        </small>
        <strong>{dream.title || '無標題'}</strong>
        <span className="line-clamp-1 text-fore-dim wrap-anywhere">{dream.description}</span>
        <TagChips tags={dream.tags} />
      </span>
    </Link>
  )
}
