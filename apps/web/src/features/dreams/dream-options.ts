import type { DreamKind, DreamView, Visibility } from '@dreamer/core'
import type { Choice } from '../../shared/ui/ChoiceGroup'

export const visibilityChoices: Choice<Visibility>[] = [
  { value: 'public', label: '公開', hint: '任何人都能看到這個夢、作品和留言，不需要登入。' },
  { value: 'private', label: '私人', hint: '只有你看得到。' },
]

export const kindChoices: Choice<DreamKind>[] = [
  { value: 'night', label: '夜裡' },
  { value: 'nap', label: '午睡' },
]

const labelOf = <T extends string>(choices: Choice<T>[], value: T) =>
  choices.find((choice) => choice.value === value)?.label

export const summaryOf = ({ kind, visibility }: Pick<DreamView, 'kind' | 'visibility'>) =>
  `${labelOf(kindChoices, kind)} · ${labelOf(visibilityChoices, visibility)}`
