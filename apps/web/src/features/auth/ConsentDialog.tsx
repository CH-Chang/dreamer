import { useState } from 'react'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { ConsentCheckbox } from './ConsentCheckbox'

interface Props {
  open: boolean
  busy: boolean
  error: string | null
  onAccept: () => void
  onDecline: () => void
}

export const ConsentDialog = ({ open, onDecline, ...form }: Props) => (
  <Dialog open={open} onClose={onDecline} title="使用前請確認">
    <ConsentForm onDecline={onDecline} {...form} />
  </Dialog>
)

function ConsentForm({ busy, error, onAccept, onDecline }: Omit<Props, 'open'>) {
  const [agreed, setAgreed] = useState(false)

  return (
    <form
      className="space-y-6 pb-5"
      onSubmit={(event) => {
        event.preventDefault()
        onAccept()
      }}
    >
      <p className="text-[0.9375rem] text-fore-dim">只需要確認這一次，確認的時間會和你的個人檔案一起保存。</p>
      <ConsentCheckbox checked={agreed} onChange={setAgreed} />
      <ErrorText>{error}</ErrorText>
      <div className="flex flex-wrap justify-end gap-3 max-sm:*:flex-1">
        <DreamButton type="button" variant="quiet" onClick={onDecline} disabled={busy}>
          不同意並登出
        </DreamButton>
        <DreamButton loading={busy} disabled={!agreed}>
          同意並繼續
        </DreamButton>
      </div>
    </form>
  )
}
