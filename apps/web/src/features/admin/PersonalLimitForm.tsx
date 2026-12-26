import type { ArtworkLimit } from '@dreamer/core'
import { useId } from 'react'
import { ChoiceGroup } from '../../shared/ui/ChoiceGroup'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { AmountField } from './AmountField'
import { periods } from './amounts'
import { kindChoices, kindName } from './kinds'
import { usePersonalLimit } from './use-personal-limit'

export function PersonalLimitForm({ limit, onSaved }: { limit: ArtworkLimit | null; onSaved: () => void }) {
  const handleId = useId()
  const form = usePersonalLimit(limit, onSaved)
  const { amounts } = form

  return (
    <form
      className="grid gap-5 pb-5"
      onSubmit={(event) => {
        event.preventDefault()
        void form.save()
      }}
    >
      {limit ? (
        <p className="text-accent wrap-anywhere">
          @{limit.scope} · {kindName(limit.type)}
        </p>
      ) : (
        <>
          <div>
            <label htmlFor={handleId} className="field-label">
              使用者的公開 ID
            </label>
            <input
              id={handleId}
              value={form.handle}
              onChange={(event) => form.setHandle(event.target.value)}
              placeholder="@"
              maxLength={21}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              data-autofocus
              className="field"
            />
          </div>
          <ChoiceGroup label="種類" value={form.type} choices={kindChoices} onChange={form.setType} />
        </>
      )}
      <div className="grid grid-cols-2 gap-5">
        {periods.map(({ period, label }) => (
          <div key={period}>
            <span aria-hidden="true" className="field-label">
              {label}
            </span>
            <AmountField
              label={`${label}上限`}
              value={amounts[period]}
              onChange={(amount) => form.setAmounts({ ...amounts, [period]: amount })}
            />
          </div>
        ))}
      </div>
      <p className="text-small text-fore-dim">0 代表不能生成</p>
      <ErrorText>{form.error}</ErrorText>
      <DreamButton loading={form.busy} disabled={!form.canSave} className="md:justify-self-start">
        儲存
      </DreamButton>
    </form>
  )
}
