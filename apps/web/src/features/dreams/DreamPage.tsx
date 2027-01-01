import type { DreamView } from '@dreamer/core'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Blank, Plate } from '../../shared/engraving'
import { isDomainError } from '../../shared/errors'
import { DreamLink } from '../../shared/ui/motion'
import { BackToCalendar, LoadError } from '../../shared/ui/Notice'
import { DreamDetailSkeleton } from '../../shared/ui/Skeleton'
import { useCapabilities } from '../../stores/connection'
import { ArtworkSection } from '../artworks/ArtworkSection'
import { useArtworks } from '../artworks/use-artworks'
import { Comments } from '../comments/Comments'
import { dreamCover } from './dream-cover'
import './dream-page.css'
import { DreamActions, DreamHead, DreamTale } from './DreamArticle'
import { DreamEditor } from './DreamEditor'
import { DreamPreview } from './DreamPreview'
import { useDream, useMonthDreams } from './use-dream'

export default function DreamPage({ id }: { id: string }) {
  const { dream, isOwner, error, reload } = useDream(id)
  const artworks = useArtworks(id, isOwner)
  const [params] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { comments } = useCapabilities()

  const openEditor = () => navigate('?edit=1', { state: { opened: true } })
  const closeEditor = () => (location.state?.opened ? navigate(-1) : navigate('.', { replace: true }))

  if (isDomainError(error, 'not-found')) return <DreamNotFound />
  if (!dream && error) return <LoadError error={error} onRetry={reload} />
  // Waits for both answers, so a picture never pushes down what is being read.
  if (!dream || (!artworks.loaded && !artworks.error)) {
    return (
      <>
        <div className="plate" aria-hidden="true" />
        <div className="max-md:pt-6">
          <DreamDetailSkeleton />
        </div>
      </>
    )
  }

  const plate = <Plate picture={{ kind: 'dream', cover: dreamCover(dream), seed: id }} />

  if (isOwner && params.has('edit')) {
    return (
      <>
        {plate}
        <DreamEditor dream={dream} onClose={closeEditor} />
      </>
    )
  }

  const hasArt = isOwner || !artworks.loaded || artworks.finished.length > 0

  return (
    <>
      {plate}
      {isOwner && <BackToCalendar />}
      <article className="dream pt-6">
        <DreamHead dream={dream} isOwner={isOwner} />
        <div className="dream-body">
          <DreamTale dream={dream} isOwner={isOwner} />
          {hasArt && <ArtworkSection dream={dream} isOwner={isOwner} artworks={artworks} />}
          <DreamActions
            dream={dream}
            isOwner={isOwner}
            comicUrl={artworks.finished.find(({ kind }) => kind === 'comic')?.url}
            onEdit={openEditor}
          />
          {comments && (
            <section aria-labelledby="comments-heading" className="dream-section">
              <h2 id="comments-heading" className="text-head">
                留言
              </h2>
              <Comments dream={dream} />
            </section>
          )}
          {isOwner && <SameDay dream={dream} />}
        </div>
      </article>
    </>
  )
}

function SameDay({ dream }: { dream: DreamView }) {
  const [year, month] = dream.date.split('-').map(Number)
  const { data: dreams } = useMonthDreams({ year, month })
  const others = dreams?.filter(({ id, date }) => date === dream.date && id !== dream.id)
  if (!others?.length) return null

  return (
    <section aria-labelledby="same-day-heading" className="dream-section">
      <h2 id="same-day-heading" className="text-head">
        同一天的夢
      </h2>
      <ul className="dream-list">
        {others.map((other) => (
          <li key={other.id}>
            <DreamPreview dream={other} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function DreamNotFound() {
  const { community } = useCapabilities()

  return (
    <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 text-center">
      <Blank />
      <h1 className="text-title">找不到這個夢境</h1>
      <p className="text-fore-dim">{community ? '它可能已被刪除，或是主人把它留給了自己。' : '它可能已被刪除。'}</p>
      <DreamLink to={community ? '/explore' : '/calendar'} variant="ghost">
        {community ? '看看別人的夢' : '回到日曆'}
      </DreamLink>
    </div>
  )
}
