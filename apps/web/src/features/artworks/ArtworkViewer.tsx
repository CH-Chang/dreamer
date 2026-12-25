import type { ArtworkView } from '@dreamer/core'
import { useState } from 'react'
import { localDate } from '../../shared/dates'
import { Icon } from '../../shared/motifs'
import { Dialog, DreamButton, IconButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { ArtworkCard } from './ArtworkCard'
import { MediaFrame } from './MediaFrame'
import { useArtworkFile } from './use-artwork-file'

const STRIP_RATIO = 2.2

const kindNames = { comic: '漫畫', video: '影片' }

export function ArtworkViewer({ artworks, title }: { artworks: ArtworkView[]; title: string }) {
  const [index, setIndex] = useState(0)
  const [enlarged, setEnlarged] = useState(false)
  const [isStrip, setIsStrip] = useState(false)
  const artwork = artworks[index]
  const file = useArtworkFile(artwork, title)

  const navigation = artworks.length > 1 && (
    <div className="flex items-center justify-center gap-4">
      <IconButton label="上一個作品" disabled={index === 0} onClick={() => setIndex(index - 1)}>
        <Icon name="prev" />
      </IconButton>
      <span className="text-label text-fore-dim tabular-nums">
        {index + 1} / {artworks.length}
      </span>
      <IconButton label="下一個作品" disabled={index === artworks.length - 1} onClick={() => setIndex(index + 1)}>
        <Icon name="next" />
      </IconButton>
    </div>
  )

  return (
    <div className="grid w-full gap-3">
      <ArtworkCard
        key={artwork.id}
        artwork={artwork}
        title={title}
        paused={enlarged}
        onEnlarge={() => setEnlarged(true)}
      />
      {navigation}
      <p className="text-center text-label text-fore-dim">
        {kindNames[artwork.kind]} · {localDate(artwork.created_at)}
      </p>
      <div className="flex flex-wrap justify-center">
        <DreamButton type="button" variant="quiet" size="sm" onClick={() => setEnlarged(true)}>
          放大檢視
        </DreamButton>
        <DreamButton type="button" variant="quiet" size="sm" loading={file.busy} onClick={file.download}>
          下載
        </DreamButton>
        {file.canShare && (
          <DreamButton type="button" variant="quiet" size="sm" disabled={file.busy} onClick={file.share}>
            分享檔案
          </DreamButton>
        )}
      </div>
      <ErrorText>{file.error}</ErrorText>
      <Dialog
        open={enlarged}
        onClose={() => setEnlarged(false)}
        title={kindNames[artwork.kind]}
        className="h-dvh max-h-none! w-screen max-w-none! shrink-0 rounded-none! pt-[env(safe-area-inset-top)]"
      >
        <div className="art-stage" data-strip={isStrip || undefined} tabIndex={isStrip ? 0 : undefined}>
          <MediaFrame key={artwork.id} url={artwork.url}>
            {(media) =>
              artwork.kind === 'video' ? (
                <video
                  {...media}
                  aria-label={`${title || '夢境'}的影片`}
                  playsInline
                  controls
                  autoPlay
                  onLoadedMetadata={() => setIsStrip(false)}
                />
              ) : (
                <img
                  {...media}
                  alt={`${title || '夢境'}的漫畫`}
                  onLoad={({ currentTarget }) =>
                    setIsStrip(currentTarget.naturalHeight > currentTarget.naturalWidth * STRIP_RATIO)
                  }
                />
              )
            }
          </MediaFrame>
        </div>
        {navigation}
      </Dialog>
    </div>
  )
}
