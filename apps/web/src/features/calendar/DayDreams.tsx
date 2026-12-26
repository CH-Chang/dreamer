import type { DreamView } from '@dreamer/core'
import { useState } from 'react'
import { dateLabel } from '../../shared/dates'
import { phaseName } from '../../shared/engraving'
import { Icon } from '../../shared/motifs'
import { DreamButton } from '../../shared/ui/motion'
import { SearchListSkeleton } from '../../shared/ui/Skeleton'
import { DreamForm } from '../dreams/DreamForm'
import { DreamPreview } from '../dreams/DreamPreview'
import { TitleChoices } from '../dreams/TitleChoices'
import { useDreamDraft } from '../dreams/use-dream-draft'
import { lunarDate, phaseOn } from './moon-phase'

interface Props {
  date: string
  dreams: DreamView[]
  loaded: boolean
  onSending: (sending: boolean) => void
  onSaved: (dream: DreamView) => void
}

export function DayDreams({ date, dreams, loaded, onSending, onSaved }: Props) {
  const hasDraft = useDreamDraft(date).description !== ''
  const [writing, setWriting] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [savedId, setSavedId] = useState<string | null>(null)
  const showForm = loaded && (writing || publishing || hasDraft || !dreams.length)

  return (
    <section aria-labelledby="day-heading" className="day-dreams">
      <header>
        <h2 id="day-heading" className="text-head">
          {dateLabel(date)}
        </h2>
        <p className="text-small text-fore-dim">
          {lunarDate(date)}，{phaseName(phaseOn(date))}
        </p>
      </header>
      {!loaded && <SearchListSkeleton />}
      {dreams.length > 0 && (
        <ul aria-label="當日夢境" hidden={publishing} className="dream-list">
          {dreams.map((dream) => (
            <li key={dream.id}>
              <DreamPreview dream={dream} />
              {dream.id === savedId && dream.title_candidates.length > 0 && <TitleChoices dream={dream} />}
            </li>
          ))}
        </ul>
      )}
      {showForm && (
        <DreamForm
          date={date}
          autoFocus={writing}
          publishing={publishing}
          onPublishing={setPublishing}
          onSending={onSending}
          onSaved={(dream) => {
            setWriting(false)
            setPublishing(false)
            setSavedId(dream.id)
            onSaved(dream)
          }}
        />
      )}
      {loaded && !showForm && (
        <DreamButton type="button" icon={<Icon name="plus" />} className="w-full" onClick={() => setWriting(true)}>
          再記一個夢
        </DreamButton>
      )}
    </section>
  )
}
