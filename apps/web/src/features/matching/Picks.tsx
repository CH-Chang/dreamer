import { Icon, type IconName } from '../../shared/motifs/Icon'

interface Choice<T> {
  value: T
  label: string
  icon?: IconName
}

interface Props<T extends string> {
  label: string
  all?: Omit<Choice<T>, 'value'>
  choices: Choice<T>[]
  picked: T[]
  disabled?: boolean
  onPick: (value: T) => void
  onAll?: () => void
}

export const Picks = <T extends string>({ label, all, choices, picked, disabled, onPick, onAll }: Props<T>) => (
  <fieldset disabled={disabled} className="min-w-0">
    <legend className="field-label">{label}</legend>
    <div className="choices">
      {all && (
        <button type="button" aria-pressed={!picked.length} onClick={onAll} className="chip">
          {all.icon && <Icon name={all.icon} />}
          {all.label}
        </button>
      )}
      {choices.map(({ value, label, icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={picked.includes(value)}
          onClick={() => onPick(value)}
          className="chip"
        >
          {icon && <Icon name={icon} />}
          {label}
        </button>
      ))}
    </div>
  </fieldset>
)
