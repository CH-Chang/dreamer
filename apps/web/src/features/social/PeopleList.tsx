import type { PersonView } from '@dreamer/core'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon, OmenAvatar } from '../../shared/motifs'
import { DreamLink } from '../../shared/ui/motion'
import { useSession } from '../../stores/session'
import { hasPage } from '../messages/format'
import { messagesAddress, personAddress } from '../people/use-person'
import { PagedList } from './PagedList'
import { RelationButton } from './RelationButton'
import type { Pages } from './use-pages'

interface Props {
  label: string
  pages: Pages<PersonView>
  empty: ReactNode
  withMessages?: boolean
}

export function PeopleList({ label, pages, empty, withMessages = false }: Props) {
  const myHandle = useSession((state) => state.user?.handle)

  return (
    <PagedList label={label} pages={pages} empty={empty}>
      {(person) => (
        <li key={person.handle} className="flex flex-wrap items-center gap-x-2 border-b border-line py-2.5">
          {hasPage(person.handle) ? (
            <Link
              to={personAddress(person.handle)}
              className="flex min-h-11 min-w-0 flex-1 items-center gap-3 transition-colors hover:text-accent-bright"
            >
              <Identity person={person} note={`@${person.handle}`} />
            </Link>
          ) : (
            <span className="flex min-h-11 min-w-0 flex-1 items-center gap-3">
              <Identity person={person} note="匿名聊天" />
            </span>
          )}
          {withMessages && !person.blocked && (
            <DreamLink
              to={messagesAddress(person.handle)}
              variant="quiet"
              icon={<Icon name="comment" />}
              aria-label={`傳訊息給 ${person.name}`}
              title="傳訊息"
              className="btn-icon"
            />
          )}
          {person.handle !== myHandle && (person.blocked || hasPage(person.handle)) && (
            <RelationButton person={person} relation={person} size="sm" />
          )}
        </li>
      )}
    </PagedList>
  )
}

const Identity = ({ person: { handle, name, avatar_url }, note }: { person: PersonView; note: string }) => (
  <>
    <OmenAvatar seed={handle} src={avatar_url} size={44} name={name} />
    <span className="grid min-w-0 leading-normal">
      <span className="wrap-anywhere">{name}</span>
      <span className="text-label text-fore-dim wrap-anywhere">{note}</span>
    </span>
  </>
)
