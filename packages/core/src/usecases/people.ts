import type { Conversation, Match, Tie, User } from '../domain/entities'
import type { Repository, Store } from '../ports/store'
import { findByHandle, notFound, readTie, toPublicAuthor, type PublicAuthor, type Viewer } from './context'

export interface Relation {
  follows: boolean
  followedBy: boolean
  blocked: boolean
}

export type PersonView = PublicAuthor & Relation

export const toRelation = (tie?: Tie): Relation => ({
  follows: tie?.follows ?? false,
  followedBy: tie?.followed_by ?? false,
  blocked: tie?.blocks ?? false,
})

export async function readSides<T extends Tie | Conversation | Match>(
  repository: Repository<T>,
  userId: string,
  otherId: string,
): Promise<{ mine?: T; theirs?: T }> {
  const both = [userId, otherId]
  const rows = await (repository as unknown as Repository<Tie | Conversation>).find({ where: { user_id: both, other_id: both } })
  const sideOf = (id: string) => rows.find(({ user_id }) => user_id === id) as T | undefined
  return { mine: sideOf(userId), theirs: sideOf(otherId) }
}

export async function readPeople(store: Store, viewer: Viewer, ids: string[]) {
  const id = [...new Set(ids)]
  const [users, ties] = await Promise.all([
    store.users.find({ where: { id } }),
    viewer ? store.ties.find({ where: { user_id: viewer, other_id: id } }) : [],
  ])
  const tieOf = new Map(ties.map((tie) => [tie.other_id, tie]))
  return new Map(
    users.map((user) => {
      const tie = tieOf.get(user.id)
      const person: PersonView = { ...toPublicAuthor(user), ...toRelation(tie) }
      return [user.id, { person, isHidden: tie?.is_hidden ?? false }]
    }),
  )
}

// A person who blocked the viewer looks the same as one who does not exist.
export async function findPerson(store: Store, viewer: Viewer, handle: string): Promise<{ user: User; tie?: Tie } | null> {
  const user = await findByHandle(store, handle)
  if (!user) return null
  const tie = await readTie(store, viewer, user.id)
  return tie?.blocked_by ? null : { user, tie }
}

export async function requirePerson(store: Store, viewer: Viewer, handle: string) {
  const found = await findPerson(store, viewer, handle)
  if (!found) throw notFound('使用者')
  return found
}
