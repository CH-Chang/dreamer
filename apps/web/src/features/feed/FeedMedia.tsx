import type { ArtworkView } from '@dreamer/core'
import { useEffect, useRef, type CSSProperties } from 'react'
import { NoticeError } from '../../shared/errors'
import { Icon } from '../../shared/motifs'
import { DreamPulse } from '../../shared/ui/DreamPulse'
import { LoadError } from '../../shared/ui/Notice'
import { MediaFrame, type MediaProps } from '../artworks/MediaFrame'
import { thumbnailOf, usePicture } from '../public-dreams/pictures'
import { frameRatio } from './frame-ratio'

const unreadable = new NoticeError('無法顯示這個檔案，請重試')

interface Props {
  artwork: ArtworkView
  title: string
  playing: boolean
  muted: boolean
  onToggle: () => void
}

export function FeedMedia({ artwork, title, playing, muted, onToggle }: Props) {
  const isVideo = artwork.kind === 'video'
  const thumbnail = usePicture(thumbnailOf(artwork.url)).picture
  const full = usePicture(isVideo ? null : artwork.url)
  const shown = full.picture ?? thumbnail

  return (
    <div
      className="feed-art"
      data-kind={artwork.kind}
      style={shown ? ({ '--ratio': frameRatio(shown.ratio) } as CSSProperties) : undefined}
    >
      {thumbnail && <img src={thumbnail.src} alt="" className="feed-haze" />}
      {shown && <img src={shown.src} alt={isVideo ? '' : `${title}的漫畫`} className="feed-picture" />}
      {isVideo && (
        <MediaFrame url={artwork.url}>
          {(media) => (
            <FeedVideo {...media} label={`${title}的影片`} playing={playing} muted={muted} onToggle={onToggle} />
          )}
        </MediaFrame>
      )}
      {full.error != null && <LoadError error={unreadable} onRetry={full.retry} />}
      {!shown && !isVideo && !full.error && <DreamPulse text="載入中" />}
    </div>
  )
}

interface VideoProps extends MediaProps, Pick<Props, 'playing' | 'muted' | 'onToggle'> {
  label: string
}

function FeedVideo({ src, label, playing, muted, onToggle, onError }: VideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const progressRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const video = videoRef.current!
    // Browsers refuse playback in a power-saving mode; the still picture is enough then.
    if (playing) video.play().catch(() => undefined)
    else video.pause()
  }, [playing])

  return (
    <>
      <video
        ref={videoRef}
        src={src}
        aria-label={label}
        muted={muted}
        loop
        playsInline
        preload="auto"
        onError={onError}
        onTimeUpdate={({ currentTarget: { currentTime, duration } }) => {
          progressRef.current!.style.transform = `scaleX(${currentTime / duration || 0})`
        }}
        className="feed-picture"
      />
      <button type="button" aria-label={playing ? '暫停' : '播放'} onClick={onToggle} className="feed-hold">
        {!playing && <Icon name="play" />}
      </button>
      <span className="feed-progress" aria-hidden="true">
        <span ref={progressRef} />
      </span>
    </>
  )
}
