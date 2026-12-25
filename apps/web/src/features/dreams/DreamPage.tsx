import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { isDomainError } from '../../shared/errors'
import { DreamLink } from '../../shared/ui/motion'
import { BackToCalendar, LoadError } from '../../shared/ui/Notice'
import { DreamDetailSkeleton } from '../../shared/ui/Skeleton'
import { useCapabilities } from '../../stores/connection'
import { ArtworkSection } from '../artworks/ArtworkSection'
import { useArtworks } from '../artworks/use-artworks'
import { Comments } from '../comments/Comments'
import { DreamArticle } from './DreamArticle'
import { DreamEditor } from './DreamEditor'
import './dream-page.css'
import { useDream } from './use-dream'

export default function DreamPage({ id }: { id: string }) {
  const { dream, isOwner, error, reload } = useDream(id)
  const artworks = useArtworks(id, isOwner)
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { comments } = useCapabilities()
  const editing = params.has('edit')

  const openEditor = () => navigate('?edit=1', { state: { opened: true } })
  const closeEditor = () => (location.state?.opened ? navigate(-1) : navigate('.', { replace: true }))

  if (isDomainError(error, 'not-found')) return <DreamNotFound />
  if (!dream && error) return <LoadError error={error} onRetry={reload} />
  // The layout depends on having a picture, so it waits for both answers instead of moving the text.
  if (!dream || (!artworks.loaded && !artworks.error)) return <DreamDetailSkeleton />

  const hasCard = isOwner || !artworks.loaded || artworks.finished.length > 0

  return (
    <>
      {isOwner && <BackToCalendar />}
      <article className="dream" data-plain={!hasCard || undefined}>
        {isOwner && editing ? (
          <div className="dream-tale">
            <DreamEditor dream={dream} onClose={closeEditor} />
          </div>
        ) : (
          <DreamArticle dream={dream} isOwner={isOwner} onEdit={openEditor} />
        )}
        {hasCard && <ArtworkSection dream={dream} isOwner={isOwner} artworks={artworks} />}
        {comments && (
          <section aria-labelledby="comments-heading" className="dream-margin">
            <h2 id="comments-heading" className="font-serif text-[1.375rem]">
              留言
            </h2>
            <Comments dream={dream} />
          </section>
        )}
      </article>
    </>
  )
}

function DreamNotFound() {
  const { community } = useCapabilities()

  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 text-center">
      <h1 className="font-serif text-heading">找不到這個夢境</h1>
      <p className="text-fore-dim">{community ? '它可能已被刪除，或是主人把它留給了自己。' : '它可能已被刪除。'}</p>
      <DreamLink to={community ? '/explore' : '/calendar'} variant="ghost">
        {community ? '看看別人的夢' : '回到日曆'}
      </DreamLink>
    </div>
  )
}
