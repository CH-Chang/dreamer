import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import type { Choice } from './choices'

export const Choices = ({ choices }: { choices: Choice[] }) => (
  <ul className="-mx-3">
    {choices.map(([label, choose], index) => (
      <li key={label}>
        <button
          type="button"
          className="menu-item w-full hover:bg-ground-700 hover:text-accent-bright"
          onClick={choose}
          autoFocus={index === 0}
        >
          {label}
        </button>
      </li>
    ))}
  </ul>
)

interface ConfirmProps {
  text: string
  action: string
  onConfirm: () => Promise<void>
  onCancel: () => void
}

export function Confirm({ text, action, onConfirm, onCancel }: ConfirmProps) {
  const { run, busy, error } = useAction(onConfirm)

  return (
    <>
      <p className="text-fore-dim">{text}</p>
      <ErrorText>{error}</ErrorText>
      <div className="mt-6 flex justify-end gap-3 max-sm:*:flex-1">
        <DreamButton type="button" variant="quiet" onClick={onCancel} autoFocus>
          取消
        </DreamButton>
        <DreamButton type="button" variant="danger" loading={busy} onClick={run}>
          {action}
        </DreamButton>
      </div>
    </>
  )
}
