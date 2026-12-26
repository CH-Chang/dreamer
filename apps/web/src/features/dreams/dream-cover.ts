import type { DreamView } from '@dreamer/core'
import { coverOf } from '../../shared/engraving'

export const dreamCover = ({ title, description, id }: Pick<DreamView, 'title' | 'description' | 'id'>) =>
  coverOf({ title, content: description, id })
