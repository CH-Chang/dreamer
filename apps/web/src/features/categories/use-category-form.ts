import type { CategoryView } from '@dreamer/core'
import { useState } from 'react'
import { useAction } from '../../shared/use-action'

export type CategoryFields = Pick<CategoryView, 'name' | 'color' | 'icon'>

export const colors = [
  { value: '#8B5CF6', name: '紫色' },
  { value: '#3B82F6', name: '藍色' },
  { value: '#10B981', name: '綠色' },
  { value: '#F59E0B', name: '琥珀色' },
  { value: '#EF4444', name: '紅色' },
  { value: '#EC4899', name: '粉紅色' },
  { value: '#6366F1', name: '靛色' },
  { value: '#14B8A6', name: '青色' },
  { value: '#F97316', name: '橙色' },
  { value: '#84CC16', name: '萊姆色' },
]

export const icons = [...'💼🎨🎵🏠⭐🌙🌈🔥💡🎬📝🧘🎮🌿📚', '✈️', '🏋️', '🍽️', '❤️', '☀️']

export function useCategoryForm(category: CategoryView | undefined, onSubmit: (fields: CategoryFields) => Promise<void>) {
  const [fields, setFields] = useState<CategoryFields>({
    name: category?.name ?? '',
    color: category?.color || colors[0].value,
    icon: category?.icon ?? icons[0],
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
