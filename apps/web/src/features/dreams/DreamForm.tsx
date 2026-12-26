import type { DreamView } from '@dreamer/core'
import type { KeyboardEvent } from 'react'
import { isComposing } from '../../shared/ui/isComposing'
import { MicButton } from '../../shared/ui/MicButton'
import { DreamButton } from '../../shared/ui/motion'
import './compose.css'
import { PublishStep } from './PublishStep'
import { useDreamDraft } from './use-dream-draft'
import { TextPhase, WritingField } from './WritingField'

interface Props {
  date: string
  autoFocus: boolean
  publishing: boolean
  onPublishing: (publishing: boolean) => void
  onSending: (sending: boolean) => void
  onSaved: (dream: DreamView) => void
}

export function DreamForm({ date, autoFocus, publishing, onPublishing, onSending, onSaved }: Props) {
  const draft = useDreamDraft(date)

  if (publishing) {
    return <PublishStep draft={draft} onBack={() => onPublishing(false)} onSending={onSending} onSaved={onSaved} />
  }

  const continueToPublish = () => {
    if (!draft.isEmpty && !draft.saving) onPublishing(true)
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey) || isComposing(event)) return
    event.preventDefault()
    continueToPublish()
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        continueToPublish()
      }}
    >
      <WritingField
        value={draft.description}
        onChange={(description) => draft.change({ description })}
        onKeyDown={handleKeyDown}
        readOnly={draft.saving}
        autoFocus={autoFocus}
        rows={5}
        placeholder="我記得有一片很黑的水"
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <DreamButton loading={draft.saving} disabled={draft.isEmpty} className="max-md:w-full">
          封進信裡
        </DreamButton>
        <TextPhase text={draft.description} />
        <div className="ml-auto">
          <MicButton onTranscript={draft.append} disabled={draft.saving} />
        </div>
      </div>
    </form>
  )
}
