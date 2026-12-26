import { useId } from 'react'
import { useLocation } from 'react-router-dom'
import { Dialog, DreamButton, DreamLink } from '../../shared/ui/motion'
import { rememberReturnTo } from '../auth/return-to'

interface Props {
  open: boolean
  title: string
  onClose: () => void
}

export function SignInPrompt({ open, title, onClose }: Props) {
  const { pathname, search } = useLocation()
  const messageId = useId()

  return (
    <Dialog open={open} onClose={onClose} title={title} describedBy={messageId} className="sm:max-w-sm">
      <p id={messageId} className="text-fore-dim">
        登入後會回到這一頁。
      </p>
      <div className="mt-6 flex justify-end gap-3 max-sm:*:flex-1">
        <DreamButton type="button" variant="quiet" onClick={onClose}>
          取消
        </DreamButton>
        <DreamLink to="/" onClick={() => rememberReturnTo(pathname + search)} data-autofocus>
          登入
        </DreamLink>
      </div>
    </Dialog>
  )
}
