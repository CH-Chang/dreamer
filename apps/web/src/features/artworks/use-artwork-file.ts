import type { ArtworkView } from '@dreamer/core'
import { NoticeError } from '../../shared/errors'
import { loadMedia } from '../../shared/media/media-cache'
import { saveFile } from '../../shared/save-file'
import { useAction } from '../../shared/use-action'

async function readFile({ url, kind }: ArtworkView, title: string): Promise<File> {
  if (!url.startsWith('drive://')) throw new NoticeError('這個檔案無法下載')
  const blob = await loadMedia(url)
  const extension = blob.type.split('/')[1] ?? (kind === 'video' ? 'mp4' : 'png')
  return new File([blob], `${title || '夢境'}.${extension}`, { type: blob.type })
}

export function useArtworkFile(artwork: ArtworkView, title: string) {
  const download = useAction(async () => {
    saveFile(await readFile(artwork, title))
  })

  const share = useAction(async () => {
    const files = [await readFile(artwork, title)]
    if (!navigator.canShare({ files })) throw new NoticeError('這個裝置無法分享此檔案，請改用下載')
    await navigator.share({ files, title }).catch((error: DOMException) => {
      if (error.name !== 'AbortError') throw new NoticeError('分享沒有完成，請再試一次')
    })
  })

  return {
    download: download.run,
    share: share.run,
    canShare: 'canShare' in navigator,
    busy: download.busy || share.busy,
    error: download.error ?? share.error,
  }
}
