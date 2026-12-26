import { PageHead } from '../../shared/ui/PageHead'
import { gateway } from '../../stores/session'
import { BackButton } from '../people/BackButton'
import { followLists, type FollowList } from './follow-lists'
import { PeopleList } from './PeopleList'
import { usePages } from './use-pages'

export default function PeoplePage({ handle, list }: { handle: string; list: FollowList }) {
  const { title, empty } = followLists[list]
  const pages = usePages(`social/${list}/${handle}`, (cursor) => gateway().social[list](handle, cursor))

  return (
    <div className="grid max-w-2xl gap-6">
      <PageHead title={title} back={<BackButton />} note={<span className="text-accent wrap-anywhere">@{handle}</span>} />
      <PeopleList label={title} pages={pages} empty={<p className="py-8 text-fore-dim">{empty}</p>} />
    </div>
  )
}
