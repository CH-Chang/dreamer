import { useId } from 'react'
import type { HandleFieldState } from './use-handle-field'

const messages = {
  current: '這是你現在的 ID',
  checking: '正在確認是否可用',
  free: '這個 ID 可以使用',
  taken: '這個 ID 已有人使用',
  invalid: '3 到 20 個字，只能用小寫英文、數字和底線，並以英文開頭',
}

export function HandleField({ field }: { field: HandleFieldState }) {
  const id = useId()
  const { value, setValue, availability, error } = field
  const isRefused = availability === 'taken' || availability === 'invalid'

  return (
    <div>
      <label htmlFor={id} className="field-label">
        公開 ID
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        aria-invalid={isRefused}
        aria-describedby={`${id}-state`}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        className="field"
      />
      <p id={`${id}-state`} role="status" className={`mt-1 text-small ${isRefused ? 'text-warn' : 'text-fore-dim'}`}>
        {error ?? messages[availability]}
      </p>
    </div>
  )
}
