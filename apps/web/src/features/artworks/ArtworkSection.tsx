import type { DreamView } from '@dreamer/core'
import { Cover } from '../../shared/engraving'
import { LoadError } from '../../shared/ui/Notice'
import { dreamCover } from '../dreams/dream-cover'
import './artworks.css'
import { ArtworkViewer } from './ArtworkViewer'
import { GenerateButton } from './GenerateButton'
import { LostArtworks } from './LostArtworks'
import { stateOf } from './progress-state'
import { UnfinishedArtworks } from './UnfinishedArtworks'
import type { useArtworks } from './use-artworks'

interface Props {
  dream: DreamView
  isOwner: boolean
  artworks: ReturnType<typeof useArtworks>
}

export function ArtworkSection({ dream, isOwner, artworks }: Props) {
  const { finished, lost, unfinished, loaded, error, reload } = artworks
  const isBusy = unfinished.some(({ artwork, generation }) => stateOf(artwork, generation) === 'busy')

  return (
    <section aria-labelledby="artworks-heading" className="dream-art">
      <h2 id="artworks-heading" className="sr-only">
        作品
      </h2>
      {finished.length > 0 && <ArtworkViewer key={finished[0].id} artworks={finished} title={dream.title} />}
      {!loaded && error != null && <LoadError error={error} onRetry={reload} />}
      {isBusy && <Cover kind={dreamCover(dream)} seed={dream.id} className="art-making" />}
      {isOwner && lost.length > 0 && <LostArtworks artworks={lost} dream={dream} />}
      {isOwner && unfinished.length > 0 && <UnfinishedArtworks items={unfinished} dream={dream} />}
      {isOwner && (
        <div className="grid gap-2">
          <GenerateButton dream={dream} />
          {loaded && !finished.length && !unfinished.length && !lost.length && (
            <p className="text-center text-small text-fore-dim">把這個夢畫成漫畫，或拍成短片。</p>
          )}
        </div>
      )}
    </section>
  )
}
