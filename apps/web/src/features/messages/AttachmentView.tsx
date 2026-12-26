import type { AttachmentView as Attachment } from '@dreamer/core'
import { useState, type CSSProperties } from 'react'
import { isGone, loadMedia } from '../../shared/media/media-cache'
import { useMediaUrl } from '../../shared/media/use-media-url'
import { Icon } from '../../shared/motifs'
import { saveFile } from '../../shared/save-file'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { useInView } from '../../shared/use-in-view'
import { MediaFrame } from '../artworks/MediaFrame'
import { thumbnailOf, usePicture } from '../public-dreams/pictures'
import { AudioPlayer } from './AudioPlayer'
import { clockLength } from './format'
import { kindNames } from './prepare-file'

const NEAR = '600px 0px'
const SCROLLER = '.mail-scroll'

const ratioOf = ({ width, height }: Attachment) =>
  ({ '--ratio': width && height ? Math.min(3, Math.max(0.5, width / height)) : 4 / 3 }) as CSSProperties

const Lost = () => <p className="message-lost">檔案已遺失</p>

const useDownload = ({ url, name }: Attachment) =>
  useAction(async () => {
    const blob = await loadMedia(url)
    saveFile(new File([blob], name, { type: blob.type }))
  })

export const AttachmentView = ({ attachment }: { attachment: Attachment }) =>
  attachment.kind === 'audio' ? <AudioAttachment attachment={attachment} /> : <Picture attachment={attachment} />

function Picture({ attachment }: { attachment: Attachment }) {
  const { kind, url, name, seconds } = attachment
  const isVideo = kind === 'video'
  const { ref, inView } = useInView(NEAR, SCROLLER)
  const { picture, error, retry } = usePicture(inView ? thumbnailOf(url) : null)
  const [isOpen, setIsOpen] = useState(false)
  const download = useDownload(attachment)

  if (isGone(error)) return <Lost />

  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label={isVideo ? `播放影片 ${name}` : `放大圖片 ${name}`}
        onClick={() => {
          if (error) retry()
          setIsOpen(true)
        }}
        className="message-picture"
        style={ratioOf(attachment)}
      >
        {picture ? (
          <img src={picture.src} alt="" />
        ) : error ? (
          <Icon name={isVideo ? 'video' : 'image'} />
        ) : (
          <span className="shimmer absolute inset-0" />
        )}
        {isVideo && (
          <span className="message-play">
            <Icon name="play" />
            {seconds && clockLength(seconds)}
          </span>
        )}
      </button>
      <Dialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        title={kindNames[kind]}
        className="h-dvh max-h-none! w-screen max-w-none! shrink-0 rounded-none! pt-[env(safe-area-inset-top)]"
      >
        <div className="message-stage">
          <MediaFrame url={url}>
            {(media) =>
              isVideo ? (
                <video {...media} aria-label={name} playsInline controls autoPlay />
              ) : (
                <img {...media} alt={name} />
              )
            }
          </MediaFrame>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <DreamButton type="button" variant="quiet" size="sm" loading={download.busy} onClick={download.run}>
            下載
          </DreamButton>
          <ErrorText>{download.error}</ErrorText>
        </div>
      </Dialog>
    </>
  )
}

function AudioAttachment({ attachment }: { attachment: Attachment }) {
  const { url, name, seconds } = attachment
  const { ref, inView } = useInView(NEAR, SCROLLER)
  const [isWanted, setIsWanted] = useState(false)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const { src, error, retry } = useMediaUrl(isWanted ? url : null)
  const download = useDownload(attachment)

  if (inView && !isWanted) setIsWanted(true)
  if (isGone(error)) return <Lost />

  return (
    <div ref={ref} className="message-audio">
      <AudioPlayer key={src} src={src} name={name} seconds={seconds} onError={() => setFailedSrc(src)} />
      <p className="message-file">{name}</p>
      {error != null && (
        <DreamButton type="button" variant="quiet" size="sm" onClick={retry}>
          無法載入，重試
        </DreamButton>
      )}
      {src && src === failedSrc && (
        <>
          <p className="text-label text-fore-dim">這個瀏覽器無法播放這段音訊</p>
          <DreamButton type="button" variant="quiet" size="sm" loading={download.busy} onClick={download.run}>
            下載
          </DreamButton>
        </>
      )}
      <ErrorText>{download.error}</ErrorText>
    </div>
  )
}
