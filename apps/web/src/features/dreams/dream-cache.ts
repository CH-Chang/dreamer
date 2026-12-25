import type { AuthoredDream, DreamView } from '@dreamer/core'
import { forgetPublicDream, updatePublicDream } from '../public-dreams/public-dreams'
import { changeResource, refreshResources } from '../../shared/resource'

const monthResource = ({ date }: DreamView) => `dreams/${date.slice(0, 7)}`

const byTime = (a: DreamView, b: DreamView) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at)

export function rememberDream(dream: DreamView) {
  changeResource<AuthoredDream>(`dream/${dream.id}`, (current) => ({ ...current, ...dream }))
  changeResource<DreamView[]>(monthResource(dream), (dreams) =>
    [...dreams.filter(({ id }) => id !== dream.id), dream].sort(byTime),
  )
  refreshResources('dreams-all', 'author/', `history/${dream.id}`)
  updatePublicDream(dream)
}

export function forgetDream(dream: DreamView) {
  changeResource<DreamView[]>(monthResource(dream), (dreams) => dreams.filter(({ id }) => id !== dream.id))
  refreshResources('dreams-all', 'author/', 'artworks-mine', 'usage/')
  forgetPublicDream(dream.id)
}
