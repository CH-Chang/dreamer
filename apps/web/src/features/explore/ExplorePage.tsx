import { useSearchParams } from 'react-router-dom'
import { DreamButton, DreamLink } from '../../shared/ui/motion'
import { useCapabilities } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { usePerson } from '../people/use-person'
import { FOLLOWING } from '../public-dreams/public-dreams'
import { Gallery } from './Gallery'
import { People } from './People'
import { rememberTilePlaces } from './sift'

export default function ExplorePage() {
  const [params, setParams] = useSearchParams()
  const user = useSession((state) => state.user)
  const { social } = useCapabilities()
  const canFollow = social && user !== null
  const isFollowing = canFollow && params.has('following')
  const author = isFollowing ? FOLLOWING : ''

  const toggleFollowing = () => {
    rememberTilePlaces()
    if (isFollowing) params.delete('following')
    else params.set('following', '1')
    setParams(params, { replace: true })
  }

  return (
    <div className="space-y-5">
      <header className="grid gap-4 md:grid-cols-2 md:items-end">
        <div>
          <h1 className="font-serif text-title">探索</h1>
          <p className="text-label text-fore-dim">別人昨晚留下的標本</p>
        </div>
        <People author={author} />
      </header>
      <Gallery
        author={author}
        filters={
          canFollow && (
            <button type="button" aria-pressed={isFollowing} onClick={toggleFollowing} className="chip">
              關注中
            </button>
          )
        }
        empty={
          isFollowing ? (
            <NothingFollowed handle={user.handle} onShowAll={toggleFollowing} />
          ) : (
            <div className="flex flex-col items-center gap-4 py-10">
              <p>這裡還沒有夢</p>
              <DreamLink to="/calendar">記下我的夢</DreamLink>
            </div>
          )
        }
      />
    </div>
  )
}

function NothingFollowed({ handle, onShowAll }: { handle: string; onShowAll: () => void }) {
  const { person } = usePerson(handle)

  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      {person?.following === 0 ? (
        <p>還沒有關注任何人。在作者的頁面按下關注，他們的夢就會出現在這裡。</p>
      ) : (
        <p>關注的人在這裡還沒有夢</p>
      )}
      <DreamButton type="button" variant="ghost" onClick={onShowAll}>
        看看大家的夢
      </DreamButton>
    </div>
  )
}
