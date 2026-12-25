import type { RateLimitInput } from '@dreamer/core'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { AmountField } from './AmountField'
import { periods } from './amounts'
import { kindName } from './kinds'
import { useDefaultLimits } from './use-default-limits'

export function DefaultLimits({ defaults }: { defaults: RateLimitInput[] }) {
  const { rows, change, canSave, save, busy, saved, error } = useDefaultLimits(defaults)

  return (
    <form
      aria-labelledby="defaults-heading"
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <h2 id="defaults-heading" className="font-serif text-xl">
        系統預設
      </h2>
      <p className="text-sm text-fore-dim">沒有個人上限的人都照這裡計算，0 代表不能生成。</p>
      <div className="limit-rows">
        {rows.map(({ limit: { type }, amounts }) => (
          <div key={type} className="limit-row limit-row-default">
            <span className="limit-name">{kindName(type)}</span>
            {periods.map(({ period, label }) => (
              <div key={period} className="limit-amount">
                <span aria-hidden="true" className="limit-label">
                  {label}
                </span>
                <AmountField
                  label={`${kindName(type)}${label}上限`}
                  value={amounts[period]}
                  onChange={(amount) => change(type, { ...amounts, [period]: amount })}
                />
              </div>
            ))}
          </div>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="mt-1 flex items-center gap-4">
        <DreamButton loading={busy} disabled={!canSave}>
          儲存預設
        </DreamButton>
        <span role="status" className="text-label text-fore-dim">
          {saved && '已儲存'}
        </span>
      </div>
    </form>
  )
}
