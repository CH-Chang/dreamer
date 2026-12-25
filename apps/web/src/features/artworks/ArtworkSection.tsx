import type { DreamView } from '@dreamer/core'
import { TarotCard } from '../../shared/motifs'
import { LoadError } from '../../shared/ui/Notice'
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
      {finished.length > 0 ? (
        <ArtworkViewer key={finished[0].id} artworks={finished} title={dream.title} />
      ) : (
        <div className="dream-card" data-busy={isBusy || undefined}>
          <TarotCard front={null} flipped />
        </div>
      )}
      {!loaded && error != null && <LoadError error={error} onRetry={reload} />}
      {isOwner && lost.length > 0 && <LostArtworks artworks={lost} dream={dream} />}
      {isOwner && unfinished.length > 0 && <UnfinishedArtworks items={unfinished} dream={dream} />}
      {isOwner && (
        <div className="space-y-3 text-center">
          {loaded && !finished.length && !unfinished.length && !lost.length && (
            <p className="text-label text-fore-dim">把這個夢畫成漫畫，或拍成短片。</p>
          )}
          <GenerateButton dream={dream} />
        </div>
      )}
    </section>
  )
}
