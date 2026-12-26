import { MAX_REPORT_NOTE_LENGTH, type ReportReason } from '@dreamer/core'
import { useId, useState } from 'react'
import { FieldCount } from '../../shared/ui/FieldCount'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { reportReasons } from './report-reasons'

interface FormProps {
  hint?: string
  onSend: (reason: ReportReason, note: string) => Promise<void>
  onClose: () => void
}

export const messageReportHint = '管理員會看到這則訊息，看不到其他對話。'

interface Props extends FormProps {
  name: string
  open: boolean
}

export function ReportForm({ hint, onSend, onClose }: FormProps) {
  const id = useId()
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [note, setNote] = useState('')
  const [sent, setSent] = useState(false)
  const { run, busy, error } = useAction(async (reason: ReportReason) => {
    await onSend(reason, note.trim())
    setSent(true)
  })

  if (sent) {
    return (
      <>
        <p role="status">謝謝你的檢舉，管理員會查看。</p>
        <div className="actions mt-6">
          <DreamButton type="button" variant="ghost" onClick={onClose} autoFocus>
            完成
          </DreamButton>
        </div>
      </>
    )
  }

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (reason) void run(reason)
      }}
    >
      {hint && <p className="text-fore-dim">{hint}</p>}
      <fieldset disabled={busy} className="min-w-0">
        <legend className="field-label">原因</legend>
        {reportReasons.map(({ value, label }, index) => (
          <label key={value} className="option">
            <input
              type="radio"
              name={id}
              checked={reason === value}
              onChange={() => setReason(value)}
              autoFocus={index === 0}
              className="tick"
            />
            {label}
          </label>
        ))}
      </fieldset>
      <div>
        <label htmlFor={id} className="field-label">
          補充說明，可以不填
        </label>
        <textarea
          id={id}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={MAX_REPORT_NOTE_LENGTH}
          readOnly={busy}
          rows={2}
          className="field resize-y"
        />
        <FieldCount length={note.length} max={MAX_REPORT_NOTE_LENGTH} />
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="actions">
        <DreamButton type="button" variant="quiet" onClick={onClose}>
          取消
        </DreamButton>
        <DreamButton loading={busy} disabled={!reason}>
          送出檢舉
        </DreamButton>
      </div>
    </form>
  )
}

export const ReportDialog = ({ name, open, ...form }: Props) => (
  <Dialog open={open} onClose={form.onClose} title={`檢舉 ${name}`} className="sm:max-w-sm">
    <ReportForm {...form} />
  </Dialog>
)
