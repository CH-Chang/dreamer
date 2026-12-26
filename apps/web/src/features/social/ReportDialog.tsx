import { MAX_REPORT_NOTE_LENGTH, type ReportReason, type ReportType } from '@dreamer/core'
import { useId, useState } from 'react'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { gateway } from '../../stores/session'
import { reportReasons } from './report-reasons'

interface FormProps {
  type: ReportType
  target: string
  onClose: () => void
}

interface Props extends FormProps {
  name: string
  open: boolean
}

export function ReportForm({ type, target, onClose }: FormProps) {
  const id = useId()
  const [reason, setReason] = useState<ReportReason | null>(null)
  const [note, setNote] = useState('')
  const [sent, setSent] = useState(false)
  const { run, busy, error } = useAction(async (reason: ReportReason) => {
    await gateway().social.report({ type, target, reason, note: note.trim() })
    setSent(true)
  })

  if (sent) {
    return (
      <>
        <p role="status">謝謝你的檢舉，管理員會查看。</p>
        <div className="mt-6 flex justify-end">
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
      {type === 'message' && <p className="text-fore-dim">管理員會看到這則訊息，看不到其他對話。</p>}
      <fieldset disabled={busy} className="min-w-0">
        <legend className="field-label">原因</legend>
        {reportReasons.map(({ value, label }, index) => (
          <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="radio"
              name={id}
              checked={reason === value}
              onChange={() => setReason(value)}
              autoFocus={index === 0}
              className="size-4.5 flex-none accent-accent"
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
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex justify-end gap-3 max-sm:*:flex-1">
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
