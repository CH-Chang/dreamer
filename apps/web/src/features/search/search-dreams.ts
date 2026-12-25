import type { CategoryView, DreamView } from '@dreamer/core'
import type { SearchQuery } from './parse-query'

export function searchDreams(dreams: DreamView[], categories: CategoryView[], { tags, since, to, text }: SearchQuery): DreamView[] {
  const names = new Set(tags.map((tag) => tag.toLowerCase()))
  const ids = new Set(categories.filter(({ name }) => names.has(name.toLowerCase())).map(({ id }) => id))
  const wanted = text.toLowerCase()
  return dreams.filter(
    (dream) =>
      (!names.size || dream.tags.some((id) => ids.has(id))) &&
      (!since || dream.date >= since) &&
      (!to || dream.date <= to) &&
      (dream.title.toLowerCase().includes(wanted) || dream.description.toLowerCase().includes(wanted)),
  )
}
