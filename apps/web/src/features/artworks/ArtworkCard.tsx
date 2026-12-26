import type { ArtworkView } from '@dreamer/core'
import { useEffect, useRef, useState } from 'react'
import { sceneBus } from '../../shared/engraving'
import { isGone } from '../../shared/media/media-cache'
import { DreamPulse } from '../../shared/ui/DreamPulse'
import { LoadError } from '../../shared/ui/Notice'
import { useMediaFile } from './use-media-file'

interface Props {
  artwork: ArtworkView
  title: string
  paused: boolean
  onEnlarge: () => void
}

export function ArtworkCard({ artwork, title, paused, onEnlarge }: Props) {
  const file = useMediaFile(artwork.url)
  const [shown, setShown] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const name = title || '夢境'

  useEffect(() => {
    if (paused) videoRef.current?.pause()
  }, [paused])

  const show = () => {
    setShown(true)
    const { left, top, width, height } = cardRef.current!.getBoundingClientRect()
    sceneBus.pulse(left + width / 2, top + height / 2, 1.6)
  }

  if (isGone(file.error) && !artwork.is_mine) return null
  if (file.error) return <LoadError error={file.error} onRetry={file.retry} />

  return (
    <div ref={cardRef} className="art-print" data-blank={!shown || undefined}>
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
            onLoadedMetadata={show}
          />
        ) : (
          <img src={file.src} alt={`${name}的漫畫`} onError={file.onError} onLoad={show} onClick={onEnlarge} />
        ))}
      {!shown && (
        <div role="status" className="art-print-note">
          <DreamPulse text={file.loadingText} />
        </div>
      )}
    </div>
  )
}
