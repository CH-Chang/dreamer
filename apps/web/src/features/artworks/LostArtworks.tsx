import type { ArtworkView, DreamView } from '@dreamer/core'
import { localDate } from '../../shared/dates'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { kindNames, useGenerate, useLostActions } from './use-artworks'

export function LostArtworks({ artworks, dream }: { artworks: ArtworkView[]; dream: DreamView }) {
  return (
    <ul aria-label="遺失的作品" className="w-full divide-y divide-line">
      {artworks.map((artwork) => (
        <LostArtwork key={artwork.id} artwork={artwork} dream={dream} />
      ))}
    </ul>
  )
}

function LostArtwork({ artwork, dream }: { artwork: ArtworkView; dream: DreamView }) {
  const { restore, remove } = useLostActions()
  const generate = useGenerate(dream)

  return (
    <li className="space-y-2 py-3">
      <div role="status" className="space-y-1">
        <p className="text-[0.9375rem]">{kindNames[artwork.kind]}已遺失</p>
        <p className="text-label text-fore-dim">
          在你的 Google 雲端硬碟找不到 {localDate(artwork.created_at)} 的檔案，可能已被刪除，或取消了分享。
          {dream.visibility === 'private' && '這個夢現在是私人的，文字都還在，你可以再公開。'}
        </p>
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-2">
        <DreamButton
          type="button"
          size="sm"
          variant="ghost"
          loading={restore.busy}
          onClick={() => restore.run(artwork)}
        >
          重新檢查
        </DreamButton>
        <DreamButton
          type="button"
          size="sm"
          variant="quiet"
          loading={generate.busy}
          onClick={() => generate.run(artwork.kind)}
        >
          重新生成
        </DreamButton>
        <DreamButton type="button" size="sm" variant="quiet" loading={remove.busy} onClick={() => remove.run(artwork)}>
          移除紀錄
        </DreamButton>
      </div>
      <ErrorText>{restore.error ?? generate.error ?? remove.error}</ErrorText>
    </li>
  )
}
