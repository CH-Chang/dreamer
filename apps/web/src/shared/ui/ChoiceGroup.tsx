import { useId, type CSSProperties } from 'react'

export interface Choice<T extends string> {
  value: T
  label: string
  hint?: string
}

interface Props<T extends string> {
  label: string
  value: T
  choices: Choice<T>[]
  disabled?: boolean
  onChange: (value: T) => void
}

export function ChoiceGroup<T extends string>({ label, value, choices, disabled, onChange }: Props<T>) {
  const name = useId()
  const index = choices.findIndex((choice) => choice.value === value)
  const hint = choices[index]?.hint

  return (
    <fieldset disabled={disabled} className="min-w-0 disabled:opacity-55">
      <legend className="field-label">{label}</legend>
      <div className="segment" style={{ '--count': choices.length, '--index': index } as CSSProperties}>
        {choices.map((choice) => (
          <label key={choice.value}>
            <input
              type="radio"
              name={name}
              checked={value === choice.value}
              onChange={() => onChange(choice.value)}
              aria-describedby={hint && value === choice.value ? `${name}-hint` : undefined}
            />
            <span className="segment-choice">{choice.label}</span>
          </label>
        ))}
      </div>
      {hint && (
        <p id={`${name}-hint`} aria-live="polite" className="mt-1.5 text-small text-fore-dim">
          <span key={value} className="ink-in">
            {hint}
          </span>
        </p>
      )}
    </fieldset>
  )
}
