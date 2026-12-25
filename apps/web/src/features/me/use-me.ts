import { useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { Visibility } from '@dreamer/core'
import { isShown, useMyArtworks } from '../artworks/use-artworks'
import { useAllDreams } from '../dreams/use-dream'

export const visibilityFilters: { value: Visibility; label: string }[] = [
  { value: 'public', label: '公開' },
  { value: 'private', label: '私人' },
]

export interface DreamCount {
  label: string
  value: number | undefined
}

export function useMyGallery() {
  const [params, setParams] = useSearchParams()
  const filter = visibilityFilters.find(({ value }) => value === params.get('show'))?.value
  const { data: dreams, error, reload } = useAllDreams()
  const { data: artworks } = useMyArtworks()

  const tiles = useMemo(
    () =>
      dreams
        ?.filter(({ visibility }) => !filter || visibility === filter)
        .map((dream) => ({
          ...dream,
          cover: artworks?.find((artwork) => artwork.dream_id === dream.id && isShown(artwork)),
          to: `/dream/${dream.id}`,
        })),
    [dreams, artworks, filter],
  )

  return {
    tiles,
    filter,
    setFilter: (value: Visibility | undefined) => setParams(value ? { show: value } : {}, { replace: true }),
    error: dreams ? null : error,
    reload,
    counts: [
      { label: '夢', value: dreams?.length },
      ...visibilityFilters.map(({ value, label }) => ({
        label,
        value: dreams?.filter(({ visibility }) => visibility === value).length,
      })),
    ] satisfies DreamCount[],
  }
}
