import type { ArtworkView } from '@dreamer/core'
import { useEffect, useRef, useState } from 'react'
import { isGone } from '../../shared/media/media-cache'
import { PhaseRow, TarotCard } from '../../shared/motifs'
import { sceneBus } from '../../shared/scene/sceneBus'
import { DreamPulse } from '../../shared/ui/DreamPulse'
import { LoadError } from '../../shared/ui/Notice'
import { useMediaFile } from './use-media-file'

const WHOLE_CARD_RATIO = 0.75

interface Props {
  artwork: ArtworkView
  title: string
  paused: boolean
  onEnlarge: () => void
}

export function ArtworkCard({ artwork, title, paused, onEnlarge }: Props) {
  const file = useMediaFile(artwork.url)
  const [ratio, setRatio] = useState(0)
  const cardRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const name = title || '夢境'

  useEffect(() => {
    if (paused) videoRef.current?.pause()
  }, [paused])

  const show = (width: number, height: number) => {
    setRatio(width / height || 1)
    const card = cardRef.current!.getBoundingClientRect()
    sceneBus.pulse(card.left + card.width / 2, card.top + card.height / 2, 1.6)
  }

  if (isGone(file.error) && !artwork.is_mine) return null
  if (file.error) {
    return (
      <div className="dream-card dream-card-error">
        <LoadError error={file.error} onRetry={file.retry} />
      </div>
    )
  }

  const front = (
    <div className="dream-front" data-whole={ratio < WHOLE_CARD_RATIO || undefined}>
      <PhaseRow />
      {file.src &&
        (artwork.kind === 'video' ? (
          <video
            ref={videoRef}
            src={file.src}
            aria-label={`${name}的影片`}
            preload="metadata"
            playsInline
            controls
            onError={file.onError}
            onLoadedMetadata={({ currentTarget }) => show(currentTarget.videoWidth, currentTarget.videoHeight)}
          />
        ) : (
          <img
            src={file.src}
            alt={`${name}的漫畫`}
            onError={file.onError}
            onLoad={({ currentTarget }) => show(currentTarget.naturalWidth, currentTarget.naturalHeight)}
            onClick={onEnlarge}
          />
        ))}
      <p aria-hidden="true">{title}</p>
    </div>
  )

  return (
    <div ref={cardRef} className="dream-card">
      <TarotCard front={front} flipped={!ratio} />
      {!ratio && (
        <div role="status" className="dream-card-note">
          <DreamPulse text={file.loadingText} />
        </div>
      )}
    </div>
  )
}
