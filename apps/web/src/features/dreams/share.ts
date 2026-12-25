import type { DreamView } from '@dreamer/core'
import { siteAddress } from '../../shared/site-address'

export const dreamAddress = (id: string) => siteAddress(`/dream/${encodeURIComponent(id)}`)

export const shareText = ({ description }: DreamView) => `我做了一個夢⋯\n${description.slice(0, 100)}\n\n#夢貘`

export function shareTargets(dream: DreamView) {
  const text = encodeURIComponent(shareText(dream))
  const url = encodeURIComponent(dreamAddress(dream.id))
  return [
    { name: 'X', href: `https://twitter.com/intent/tweet?text=${text}&url=${url}` },
    { name: 'Threads', href: `https://www.threads.net/intent/post?text=${text}%0A${url}` },
    { name: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${url}&quote=${text}` },
  ]
}
