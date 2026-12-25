import { useMemo } from 'react'
import { useCategories } from '../categories/use-categories'
import { useAllDreams } from '../dreams/use-dream'
import { parseSearchQuery } from './parse-query'
import { searchDreams } from './search-dreams'

export function useSearch(input: string) {
  const query = useMemo(() => parseSearchQuery(input), [input])
  const dreams = useAllDreams()
  const categories = useCategories()
  const missing = [dreams, categories].filter(({ data }) => data === undefined)

  const results = useMemo(
    () => dreams.data && categories.data && searchDreams(dreams.data, categories.data, query),
    [dreams.data, categories.data, query],
  )

  return {
    results,
    invalidDates: query.invalidDates ?? [],
    error: missing.find(({ error }) => error)?.error,
    retry: () => missing.forEach(({ reload }) => reload()),
  }
}
