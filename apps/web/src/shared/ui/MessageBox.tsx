import { useId } from 'react'
import { Dialog, DreamButton } from './motion'
import { ErrorText } from './Notice'

interface Props {
  open: boolean
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  busy?: boolean
  error?: string | null
  onConfirm: () => void
  onCancel: () => void
}

export function MessageBox({
  open,
  title,
  message,
  confirmText = '確定',
  cancelText = '取消',
  busy = false,
  error = null,
  onConfirm,
  onCancel,
}: Props) {
  const messageId = useId()

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      role="alertdialog"
      describedBy={messageId}
      className="sm:max-w-sm"
    >
      <p id={messageId} className="whitespace-pre-line text-fore-dim">
        {message}
      </p>
      <ErrorText>{error}</ErrorText>
      <div className="mt-6 flex justify-end gap-3 max-sm:*:flex-1">
        <DreamButton type="button" variant="quiet" onClick={onCancel} data-autofocus>
          {cancelText}
        </DreamButton>
        <DreamButton type="button" variant="danger" loading={busy} onClick={onConfirm}>
          {confirmText}
        </DreamButton>
      </div>
    </Dialog>
  )
}
