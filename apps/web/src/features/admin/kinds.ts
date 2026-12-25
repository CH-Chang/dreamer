import type { ArtworkKind } from '@dreamer/core'
import type { Choice } from '../../shared/ui/ChoiceGroup'

export const kindChoices: Choice<ArtworkKind>[] = [
  { value: 'comic', label: '漫畫' },
  { value: 'video', label: '影片' },
]

export const kindName = (kind: ArtworkKind) => kindChoices.find(({ value }) => value === kind)!.label
