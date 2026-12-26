import type { DreamView } from '@dreamer/core'
import { dateLabel } from '../../shared/dates'
import { isComposing } from '../../shared/ui/isComposing'
import { MicButton } from '../../shared/ui/MicButton'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { UnsavedGuard } from '../../shared/ui/UnsavedGuard'
import './compose.css'
import { DreamOptions } from './DreamOptions'
import { useDreamEditor } from './use-dream-editor'
import { TextPhase, WritingField } from './WritingField'

export function DreamEditor({ dream, onClose }: { dream: DreamView; onClose: () => void }) {
  const editor = useDreamEditor(dream, onClose)
  const { fields, change } = editor

  return (
    <form
      className="dream-editor max-md:pt-6"
      onSubmit={(event) => {
        event.preventDefault()
        void editor.save()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && isComposing(event)) event.preventDefault()
      }}
    >
      <p className="text-small text-fore-dim">{dateLabel(dream.date)}</p>
      <div>
        <label htmlFor="dream-title" className="field-label">
          標題
        </label>
        <input
          id="dream-title"
          value={fields.title}
          onChange={(event) => change({ title: event.target.value })}
          className="field"
        />
      </div>
      <WritingField value={fields.description} onChange={(description) => change({ description })} rows={9} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TextPhase text={fields.description} />
        <div className="flex items-center gap-2">
          <DreamButton
            type="button"
            variant="quiet"
            loading={editor.polishing}
            disabled={!fields.description.trim()}
            onClick={editor.polish}
          >
            潤飾
          </DreamButton>
          <MicButton onTranscript={editor.append} disabled={editor.saving || editor.polishing} />
        </div>
      </div>
      <DreamOptions options={fields} onChange={change} />
      <UnsavedGuard when={editor.isDirty} />
      <div className="publish-actions">
        <ErrorText>{editor.error}</ErrorText>
        <DreamButton loading={editor.saving} disabled={!editor.canSave}>
          儲存
        </DreamButton>
        <DreamButton type="button" variant="quiet" onClick={onClose} disabled={editor.saving}>
          取消
        </DreamButton>
      </div>
    </form>
  )
}
