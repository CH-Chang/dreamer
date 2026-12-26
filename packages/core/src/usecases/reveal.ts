import type { Conversation, Match } from '../domain/entities'
import { save, swap, type Store } from '../ports/store'
import { readTie } from './context'
import { readSides } from './people'
import { canSee, createSides, toOpen } from './threads'

interface Sides {
  mine: Match
  after: Match
  theirs: Match
  theirsAfter: Match
}

// Turns the chat into an ordinary conversation, or ends it when one of the two blocks the account of the other.
export async function revealChanges(store: Store, createId: () => string, { mine, after, theirs, theirsAfter }: Sides) {
  const { code, user_id, other_id } = mine
  const isHidden = (await readTie(store, user_id, other_id))?.is_hidden
  const state = isHidden ? 'closed' : 'revealed'
  const matches = [
    swap('matches', mine, { ...after, state, unread: 0 }),
    swap('matches', theirs, { ...theirsAfter, state, unread: isHidden ? 0 : Math.max(1, theirs.unread) }),
  ]
  if (isHidden) return matches

  const known = await readSides(store.conversations, user_id, other_id)
  if (!known.mine || !known.theirs) {
    const fill = (side: Conversation, { unread, last_message_id, last_at, read_at, read_up_to }: Match): Conversation => ({
      ...side,
      state: 'open',
      box: 'open',
      unread,
      last_message_id,
      last_at,
      read_at,
      read_up_to,
    })
    const [own, their] = createSides(code, user_id, other_id)
    return [...matches, save('conversations', fill(own, mine)), save('conversations', fill(their, theirs))]
  }

  const { thread_id } = known.mine
  const messages = await store.messages.find({
    where: { thread_id: code },
    orderBy: { field: 'created_at', direction: 'asc' },
  })
  const copies = messages.map((message) => ({ ...message, id: createId(), thread_id, client_id: '' }))
  const last = copies.at(-1)
  const merge = (side: Conversation, { unread }: Match): Conversation => {
    const open = toOpen(side)
    if (!last || last.created_at <= side.last_at || !canSee(side, last)) return open
    return { ...open, box: 'open', unread: side.unread + unread, last_message_id: last.id, last_at: last.created_at }
  }
  return [
    ...matches,
    swap('conversations', known.mine, merge(known.mine, mine)),
    swap('conversations', known.theirs, merge(known.theirs, theirs)),
    ...copies.map((message) => save('messages', message)),
  ]
}
