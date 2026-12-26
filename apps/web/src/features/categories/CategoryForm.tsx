import type { CategoryView } from '@dreamer/core'
import { useId, type CSSProperties } from 'react'
import { isComposing } from '../../shared/ui/isComposing'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { CategoryIcon, categoryIcons } from './CategoryIcon'
import { colors, useCategoryForm, type CategoryFields } from './use-category-form'

interface Props {
  nameLabel: string
  submitText: string
  category?: CategoryView
  onSubmit: (fields: CategoryFields) => Promise<void>
  onCancel?: () => void
}

const choice = 'grid size-11 place-items-center rounded-control transition-[scale,background-color] hover:bg-fore/5 active:scale-95'

export function CategoryForm({ nameLabel, submitText, category, onSubmit, onCancel }: Props) {
  const nameId = useId()
  const { fields, change, canSubmit, submit, busy, error } = useCategoryForm(category, onSubmit)

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && isComposing(event)) event.preventDefault()
      }}
    >
      <div>
        <label htmlFor={nameId} className="field-label">
          {nameLabel}
        </label>
        <input
          id={nameId}
          value={fields.name}
          onChange={(event) => change({ name: event.target.value })}
          autoComplete="off"
          className="field"
        />
      </div>
      <div role="group" aria-label="顏色" className="-ml-3 flex flex-wrap">
        {colors.map(({ value, name }) => (
          <button
            key={value}
            type="button"
            aria-label={name}
            aria-pressed={fields.color === value}
            onClick={() => change({ color: value })}
            className={choice}
          >
            <span
              className={`size-5 rounded-full ${fields.color === value ? 'ring-2 ring-accent ring-offset-2 ring-offset-ground-900' : ''}`}
              style={{ backgroundColor: value }}
            />
          </button>
        ))}
      </div>
      <div role="group" aria-label="圖示" className="-ml-3 flex flex-wrap">
        {categoryIcons.map(({ key, label }) => {
          const active = fields.icon === key
          return (
            <button
              key={key}
              type="button"
              aria-label={label}
              aria-pressed={active}
              onClick={() => change({ icon: key })}
              style={active ? ({ '--hue': fields.color } as CSSProperties) : undefined}
              className={`${choice} ${active ? 'hued bg-accent/15 ring-1 ring-accent/40' : 'text-fore-dim hover:text-fore'}`}
            >
              <CategoryIcon icon={key} name={label} />
            </button>
          )
        })}
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="flex justify-end gap-3">
        {onCancel && (
          <DreamButton type="button" variant="quiet" onClick={onCancel} disabled={busy}>
            取消
          </DreamButton>
        )}
        <DreamButton loading={busy} disabled={!canSubmit}>
          {submitText}
        </DreamButton>
      </div>
    </form>
  )
}
