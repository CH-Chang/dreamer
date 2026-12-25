import type { DreamView } from '@dreamer/core'
import { Link } from 'react-router-dom'
import { Sigil } from '../../shared/motifs'
import { TagChips } from '../categories/TagChips'
import './compose.css'
import { summaryOf } from './dream-options'

export function DreamPreview({ dream, showDate = false }: { dream: DreamView; showDate?: boolean }) {
  return (
    <Link to={`/dream/${dream.id}`} className="dream-preview">
      <span className="dream-preview-card">
        <Sigil seed={dream.tags[0] ?? dream.id} />
      </span>
      <span className="grid min-w-0 gap-1">
        <span className="text-label text-fore-dim">
          {showDate && `${dream.date} · `}
          {summaryOf(dream)}
        </span>
        <span className="dream-preview-title">{dream.title || '無標題'}</span>
        <span className="line-clamp-2 font-whisper text-fore-dim wrap-anywhere">{dream.description}</span>
        <TagChips tags={dream.tags} />
      </span>
    </Link>
  )
}
