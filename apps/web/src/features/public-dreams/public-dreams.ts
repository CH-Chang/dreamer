import type { ArtworkView, DreamView, FeedItem } from '@dreamer/core'
import { create } from 'zustand'
import { onMediaGone } from '../../shared/media/media-cache'
import { gateway, onAccountChange } from '../../stores/session'
import { isShown } from '../artworks/use-artworks'

export type MediaKind = 'comic' | 'video' | 'text'

export interface PublicDreams {
  items: FeedItem[]
  cursor: string | null
  ended: boolean
  loading: boolean
  error: unknown
}

export const noDreams: PublicDreams = { items: [], cursor: null, ended: false, loading: false, error: null }

// No handle looks like this.
export const FOLLOWING = '@following'

// One list per author, '' for everyone and FOLLOWING for the people one follows, so the gallery and the feed page through the same dreams.
export const usePublicDreamsStore = create<Record<string, PublicDreams>>()(() => ({}))

const requests = new Map<string, number>()

const listOf = (author: string) => usePublicDreamsStore.getState()[author] ?? noDreams

const change = (author: string, fields: Partial<PublicDreams>) =>
  usePublicDreamsStore.setState({ [author]: { ...listOf(author), ...fields } })

export async function loadMorePublicDreams(author: string) {
  const { cursor, ended, loading } = listOf(author)
  if (ended || loading) return
  const request = (requests.get(author) ?? 0) + 1
  requests.set(author, request)
  change(author, { loading: true, error: null })
  const { dreams } = gateway()
  try {
    const page = await (author && author !== FOLLOWING
      ? dreams.listPublic(author, cursor)
      : dreams.feed(cursor, { following: author === FOLLOWING }))
    if (requests.get(author) !== request) return
    const { items } = listOf(author)
    const known = new Set(items.map(({ id }) => id))
    change(author, {
      items: [...items, ...page.items.filter(({ id }) => !known.has(id))],
      cursor: page.nextCursor,
      ended: !page.nextCursor,
      loading: false,
    })
  } catch (error) {
    if (requests.get(author) === request) change(author, { error, loading: false })
  }
}

export function resetPublicDreams(author: string) {
  requests.set(author, (requests.get(author) ?? 0) + 1)
  change(author, noDreams)
}

export function resetAllPublicDreams() {
  for (const author of Object.keys(usePublicDreamsStore.getState())) resetPublicDreams(author)
}

const changeItems = (update: (items: FeedItem[]) => FeedItem[]) =>
  usePublicDreamsStore.setState((lists) =>
    Object.fromEntries(Object.entries(lists).map(([author, list]) => [author, { ...list, items: update(list.items) }])),
  )

export const forgetPublicDream = (id: string) => changeItems((items) => items.filter((item) => item.id !== id))

export const forgetAuthor = (handle: string) =>
  changeItems((items) => items.filter(({ author }) => author?.handle !== handle))

export const addToCommentCount = (id: string, amount: number) =>
  changeItems((items) =>
    items.map((item) => (item.id === id ? { ...item, comment_count: item.comment_count + amount } : item)),
  )

export const updatePublicDream = (dream: DreamView) =>
  dream.visibility === 'private'
    ? forgetPublicDream(dream.id)
    : changeItems((items) => items.map((item) => (item.id === dream.id ? { ...item, ...dream } : item)))

onAccountChange(resetAllPublicDreams)

export const coverOf = ({ artworks }: FeedItem, kind?: MediaKind): ArtworkView | undefined =>
  artworks.find((artwork) => isShown(artwork) && (!kind || artwork.kind === kind))

// A dream leaves with its last work, because the server made it private.
onMediaGone((url) =>
  changeItems((items) =>
    items.flatMap((item) => {
      const artworks = item.artworks.filter((artwork) => artwork.url !== url)
      if (artworks.length === item.artworks.length) return item
      const rest = { ...item, artworks }
      return coverOf(rest) ? rest : []
    }),
  ),
)

export const isOfKind = (item: FeedItem, kind: MediaKind | undefined) =>
  !kind || (kind === 'text' ? !coverOf(item) : coverOf(item, kind) !== undefined)
