import { useId, useState, type ReactNode } from 'react'
import { isComposing } from '../../shared/ui/isComposing'
import { DreamButton } from '../../shared/ui/motion'

const MAX_NAME_LENGTH = 100

interface Props {
  label: string
  initial: string
  submitLabel: string
  busy: boolean
  onSubmit: (name: string) => void
  actions?: ReactNode
  children?: ReactNode
}

export function FolderForm({ label, initial, submitLabel, busy, onSubmit, actions, children }: Props) {
  const id = useId()
  const [name, setName] = useState(initial)

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit(name.trim())
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && isComposing(event)) event.preventDefault()
      }}
    >
      <div>
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        <input
          id={id}
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={MAX_NAME_LENGTH}
          autoComplete="off"
          className="field"
        />
      </div>
      {children}
      <div className="flex justify-end gap-3">
        {actions}
        <DreamButton loading={busy} disabled={!name.trim()}>
          {submitLabel}
        </DreamButton>
      </div>
    </form>
  )
}
