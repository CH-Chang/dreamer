import type { PublicAuthor } from '@dreamer/core'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { blockPerson } from './relations'

interface FormProps {
  handle: string
  onClose: () => void
  onBlocked?: () => void
}

interface Props {
  person: PublicAuthor
  open: boolean
  onClose: () => void
  onBlocked?: () => void
}

export function BlockForm({ handle, onClose, onBlocked }: FormProps) {
  const { run, busy, error } = useAction(async () => {
    await blockPerson(handle)
    onClose()
    onBlocked?.()
  })

  return (
    <>
      <p className="text-fore-dim">
        你們會看不到彼此的夢和留言，也不能互相關注或傳訊息。現有的關注會解除，對方不會收到通知。
      </p>
      <ErrorText>{error}</ErrorText>
      <div className="mt-6 flex justify-end gap-3 max-sm:*:flex-1">
        <DreamButton type="button" variant="quiet" onClick={onClose} autoFocus>
          取消
        </DreamButton>
        <DreamButton type="button" variant="danger" loading={busy} onClick={run}>
          封鎖
        </DreamButton>
      </div>
    </>
  )
}

export const BlockDialog = ({ person, open, onClose, onBlocked }: Props) => (
  <Dialog open={open} onClose={onClose} title={`封鎖 ${person.name}`} className="sm:max-w-sm">
    <BlockForm handle={person.handle} onClose={onClose} onBlocked={onBlocked} />
  </Dialog>
)
