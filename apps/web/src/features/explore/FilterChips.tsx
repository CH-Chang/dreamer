import { rememberTilePlaces } from './sift'

interface Props<T extends string> {
  value: T | undefined
  options: { value: T; label: string }[]
  onChange: (value: T | undefined) => void
}

export function FilterChips<T extends string>({ value, options, onChange }: Props<T>) {
  return (
    <div role="group" aria-label="篩選" className="flex flex-wrap gap-2">
      {[{ value: undefined, label: '全部' }, ...options].map((option) => (
        <button
          key={option.label}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => {
            if (value === option.value) return
            rememberTilePlaces()
            onChange(option.value)
          }}
          className="chip"
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
