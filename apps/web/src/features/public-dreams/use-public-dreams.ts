import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigationType } from 'react-router-dom'
import { viewerId } from '../../stores/session'
import {
  FOLLOWING,
  isOfKind,
  loadMorePublicDreams,
  noDreams,
  resetPublicDreams,
  usePublicDreamsStore,
  type MediaKind,
} from './public-dreams'

export const kinds: { value: MediaKind; label: string }[] = [
  { value: 'comic', label: '漫畫' },
  { value: 'video', label: '影片' },
  { value: 'text', label: '文字' },
]

export const readKind = (params: URLSearchParams) =>
  kinds.find(({ value }) => value === params.get('kind'))?.value

export const readAuthor = (params: URLSearchParams) =>
  params.get('author') ?? (params.has('following') && viewerId() ? FOLLOWING : '')

interface Options {
  author: string
  kind: MediaKind | undefined
  // Keeps what is loaded, for a page that continues where another one was.
  keep?: boolean
}

export function usePublicDreams({ author, kind, keep = false }: Options) {
  const list = usePublicDreamsStore((lists) => lists[author]) ?? noDreams
  const { items: loaded, loading, error, ended } = list
  const isReturning = useNavigationType() === 'POP'
  const [startsFresh] = useState(!keep && !isReturning)

  useEffect(() => {
    if (startsFresh) resetPublicDreams(author)
  }, [author, startsFresh])

  const items = useMemo(() => loaded.filter((item) => isOfKind(item, kind)), [loaded, kind])
  const loadMore = useCallback(() => void loadMorePublicDreams(author), [author])

  // A page may hold nothing of the chosen kind, so loading goes on until something shows.
  const isEmpty = items.length === 0 && !ended && !loading && !error
  useEffect(() => {
    if (isEmpty) loadMore()
  }, [isEmpty, loadMore])

  return { items, loadedCount: loaded.length, loading, error, ended, loadMore }
}
