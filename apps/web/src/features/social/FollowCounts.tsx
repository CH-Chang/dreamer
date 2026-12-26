import { Link } from 'react-router-dom'
import { personAddress } from '../people/use-person'
import { followLists, type FollowList } from './follow-lists'

interface Props {
  handle: string
  counts: Record<FollowList, number> | null | undefined
}

export const FollowCounts = ({ handle, counts }: Props) => (
  <ul className="flex flex-wrap gap-x-6">
    {(['followers', 'following'] as const).map((list) => (
      <li key={list}>
        <Link
          to={`${personAddress(handle)}/${list}`}
          className="inline-flex min-h-11 min-w-11 items-baseline gap-2 py-2 transition-colors hover:text-accent-bright"
        >
          <span className="text-label text-fore-dim">{followLists[list].title}</span>{' '}
          <span className="font-serif text-lg tabular-nums">{counts?.[list] ?? '…'}</span>
        </Link>
      </li>
    ))}
  </ul>
)
