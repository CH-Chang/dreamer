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
      <header className="grid gap-1">
        <BackButton />
        <h1 className="font-serif text-title">{title}</h1>
        <p className="text-label text-accent wrap-anywhere">@{handle}</p>
      </header>
      <PeopleList label={title} pages={pages} empty={<p className="py-8 font-whisper text-fore-dim">{empty}</p>} />
    </div>
  )
}
