interface Props<T extends string> {
  label: string
  all?: string
  choices: { value: T; label: string }[]
  picked: T[]
  disabled?: boolean
  onPick: (value: T) => void
  onAll?: () => void
}

export const Picks = <T extends string>({ label, all, choices, picked, disabled, onPick, onAll }: Props<T>) => (
  <fieldset disabled={disabled} className="min-w-0">
    <legend className="field-label">{label}</legend>
    <div className="flex flex-wrap gap-1">
      {all && (
        <button type="button" aria-pressed={!picked.length} onClick={onAll} className="chip">
          {all}
        </button>
      )}
      {choices.map(({ value, label }) => (
        <button
          key={value}
          type="button"
          aria-pressed={picked.includes(value)}
          onClick={() => onPick(value)}
          className="chip"
        >
          {label}
        </button>
      ))}
    </div>
  </fieldset>
)
