import type { ArtworkKind, ModelKind } from '@dreamer/core'
import type { Choice } from '../../shared/ui/ChoiceGroup'

export const kindChoices: Choice<ArtworkKind>[] = [
  { value: 'comic', label: '漫畫' },
  { value: 'video', label: '影片' },
]

export const kindName = (kind: ModelKind) => kindChoices.find(({ value }) => value === kind)?.label ?? '文字'
