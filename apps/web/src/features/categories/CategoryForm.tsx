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
      <div role="group" aria-label="顏色" className="swatches" style={{ '--columns': 5 } as CSSProperties}>
        {colors.map(({ value, name }) => (
          <button
            key={value}
            type="button"
            aria-label={name}
            aria-pressed={fields.color === value}
            onClick={() => change({ color: value })}
            className="swatch ink"
          >
            <span className="swatch-color" style={{ backgroundColor: value }} />
          </button>
        ))}
      </div>
      <div role="group" aria-label="圖示" className="swatches" style={{ '--columns': 4 } as CSSProperties}>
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
              className={`swatch ink ${active ? 'hued bg-accent/15 ring-1 ring-accent/40' : 'text-fore-dim hover:text-fore'}`}
            >
              <CategoryIcon icon={key} name={label} />
            </button>
          )
        })}
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="actions">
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
