import { useConnection } from '../../stores/connection'
import { siteAddress } from '../../shared/site-address'

export interface TextPart {
  text: string
  href?: string
  dreamId?: string
}

const LINK = /https?:\/\/[^\s<>"「」『』（）、。，！？；：]+/g
const TRAILING = /[.,!?;:)\]]+$/

function dreamIdOf(href: string): string | undefined {
  const { serverUrl } = useConnection.getState()
  const start = [siteAddress('/dream/'), serverUrl && `${serverUrl}/dream/`].find(
    (prefix) => prefix && href.startsWith(prefix),
  )
  return start && /^[\w-]+(?=$|[/?#])/.exec(href.slice(start.length))?.[0]
}

export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = []
  let end = 0
  for (const { 0: match, index } of text.matchAll(LINK)) {
    const href = match.replace(TRAILING, '')
    if (!URL.canParse(href)) continue
    if (index > end) parts.push({ text: text.slice(end, index) })
    parts.push({ text: href, href, dreamId: dreamIdOf(href) })
    end = index + href.length
  }
  if (end < text.length) parts.push({ text: text.slice(end) })
  return parts
}
