interface Props {
  label: string
  value: string
  onChange: (value: string) => void
}

export const AmountField = ({ label, value, onChange }: Props) => (
  <input
    inputMode="numeric"
    maxLength={4}
    autoComplete="off"
    aria-label={label}
    value={value}
    onChange={({ target }) => onChange(target.value.replace(/\D/g, ''))}
    className="field md:max-w-28 font-sans tabular-nums"
  />
)
