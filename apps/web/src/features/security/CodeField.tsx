import { useId, type Ref } from 'react'

const LENGTH = 6

interface Props {
  value: string
  busy: boolean
  invalid: boolean
  onChange: (code: string) => void
  onComplete: (code: string) => void
  ref?: Ref<HTMLInputElement>
}

export function CodeField({ value, busy, invalid, onChange, onComplete, ref }: Props) {
  const id = useId()

  return (
    <div>
      <label htmlFor={id} className="field-label">
        驗證器上的六位數字
      </label>
      <input
        ref={ref}
        id={id}
        value={value}
        onChange={(event) => {
          const code = event.target.value.normalize('NFKC').replace(/\D/g, '').slice(0, LENGTH)
          onChange(code)
          if (code.length === LENGTH && code !== value) onComplete(code)
        }}
        required
        readOnly={busy}
        aria-invalid={invalid}
        inputMode="numeric"
        autoComplete="one-time-code"
        data-autofocus
        className="field text-center font-serif text-heading tracking-[0.35em] tabular-nums"
      />
    </div>
  )
}
