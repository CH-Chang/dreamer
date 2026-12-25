import { Omen } from '../../shared/motifs'
import { excerptOf } from './excerpt'

export const FeedText = ({ id, text }: { id: string; text: string }) => (
  <div className="feed-art" data-kind="text">
    <Omen seed={id} />
    <p>{excerptOf(text)}</p>
  </div>
)
