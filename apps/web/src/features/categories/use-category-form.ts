import type { CategoryView } from '@dreamer/core'
import { useState } from 'react'
import { useAction } from '../../shared/use-action'
import { categoryIcons } from './CategoryIcon'

export type CategoryFields = Pick<CategoryView, 'name' | 'color' | 'icon'>

export const colors = [
  { value: '#f0cf85', name: '月金色' },
  { value: '#e2b49a', name: '晚霞色' },
  { value: '#f2917a', name: '珊瑚色' },
  { value: '#d68fa8', name: '薔薇色' },
  { value: '#b69cd9', name: '紫霧色' },
  { value: '#8da9dc', name: '夜藍色' },
  { value: '#7cc4c0', name: '湖青色' },
  { value: '#9bc49a', name: '苔綠色' },
  { value: '#bfdc55', name: '螢光綠' },
  { value: '#c4bfb0', name: '銀灰色' },
]

export function useCategoryForm(category: CategoryView | undefined, onSubmit: (fields: CategoryFields) => Promise<void>) {
  const [fields, setFields] = useState<CategoryFields>({
    name: category?.name ?? '',
    color: category?.color || colors[0].value,
    icon: category?.icon ?? categoryIcons[0].key,
  })
  const name = fields.name.trim()

  const submission = useAction(async () => {
    await onSubmit({ ...fields, name })
    if (!category) setFields((current) => ({ ...current, name: '' }))
  })

  return {
    fields,
    change: (patch: Partial<CategoryFields>) => setFields((current) => ({ ...current, ...patch })),
    canSubmit: name !== '',
    submit: () => (name ? submission.run() : undefined),
    busy: submission.busy,
    error: submission.error,
  }
}
