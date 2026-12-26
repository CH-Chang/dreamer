import type { FeedItem } from '@dreamer/core'
import { Cover } from '../../shared/engraving'
import { dreamCover } from '../dreams/dream-cover'
import { excerptOf } from './excerpt'

export const FeedText = ({ dream }: { dream: FeedItem }) => (
  <div className="feed-art" data-kind="text">
    <Cover kind={dreamCover(dream)} seed={dream.id} />
    <p>{excerptOf(dream.description)}</p>
  </div>
)
