import { Blank } from '../../shared/engraving'
import { DreamLink } from '../../shared/ui/motion'
import { PageHead } from '../../shared/ui/PageHead'
import { gateway } from '../../stores/session'
import { BackToMe } from '../me/BackToMe'
import { PeopleList } from './PeopleList'
import { usePages } from './use-pages'

export default function FriendsPage() {
  const pages = usePages('social/friends', (cursor) => gateway().social.friends(cursor))

  return (
    <div className="grid max-w-2xl gap-6">
      <PageHead title="好友" back={<BackToMe />} note="互相關注就是好友，這份名單只有你看得到。" />
      <PeopleList
        label="好友"
        pages={pages}
        withMessages
        empty={
          <div className="grid justify-items-start gap-4 py-8">
            <Blank className="-ml-3.5" />
            <p className="text-fore-dim">還沒有好友</p>
            <DreamLink to="/explore" variant="ghost">
              看看別人的夢
            </DreamLink>
          </div>
        }
      />
    </div>
  )
}
