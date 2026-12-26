import type { FeedItem } from '@dreamer/core'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { OmenAvatar } from '../../shared/motifs'
import { personAddress } from '../people/use-person'
import { noDreams, usePublicDreamsStore } from '../public-dreams/public-dreams'

const MAX_PEOPLE = 12

function authorsOf(items: FeedItem[]) {
  const authors = new Map<string, NonNullable<FeedItem['author']>>()
  for (const { author } of items) {
    if (author) authors.set(author.handle, author)
    if (authors.size === MAX_PEOPLE) break
  }
  return [...authors.values()]
}

export function People({ author }: { author: string }) {
  const { items } = usePublicDreamsStore((lists) => lists[author]) ?? noDreams
  const people = useMemo(() => authorsOf(items), [items])

  return (
    <ul aria-label="作夢的人" className="explore-people">
      {people.map(({ handle, name, avatar_url }) => (
        <li key={handle}>
          <Link to={personAddress(handle)}>
            <OmenAvatar seed={handle} src={avatar_url} size={42} name={name} />
            <span>{name}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
