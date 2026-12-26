import { DreamLink } from '../../shared/ui/motion'
import { gateway } from '../../stores/session'
import { BackToMe } from '../me/BackToMe'
import { PeopleList } from './PeopleList'
import { usePages } from './use-pages'

export default function FriendsPage() {
  const pages = usePages('social/friends', (cursor) => gateway().social.friends(cursor))

  return (
    <div className="grid max-w-2xl gap-6">
      <header className="grid gap-1">
        <BackToMe />
        <h1 className="font-serif text-title">好友</h1>
        <p className="text-sm text-fore-dim">互相關注就是好友，這份名單只有你看得到。</p>
      </header>
      <PeopleList
        label="好友"
        pages={pages}
        withMessages
        empty={
          <div className="grid justify-items-start gap-4 py-8">
            <p className="font-whisper text-fore-dim">還沒有好友</p>
            <DreamLink to="/explore" variant="ghost">
              看看別人的夢
            </DreamLink>
          </div>
        }
      />
    </div>
  )
}
