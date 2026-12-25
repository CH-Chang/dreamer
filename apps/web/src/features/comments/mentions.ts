import type { PublicAuthor } from '@dreamer/core'

export interface MentionQuery {
  start: number
  text: string
}

export interface TextPart {
  text: string
  mentioned: PublicAuthor | undefined
}

const OPEN_MENTION = /(?:^|[^\w.])@([^\s@]*)$/

export function findMentionQuery(text: string, caret: number): MentionQuery | null {
  const query = OPEN_MENTION.exec(text.slice(0, caret))?.[1]
  return query === undefined ? null : { start: caret - query.length - 1, text: query }
}

export const completeMention = (text: string, { start, text: query }: MentionQuery, handle: string) => {
  const before = `${text.slice(0, start)}@${handle} `
  return { text: before + text.slice(start + 1 + query.length).trimStart(), caret: before.length }
}

export function splitMentions(text: string, mentions: PublicAuthor[]): TextPart[] {
  const byHandle = new Map(mentions.map((author) => [`@${author.handle}`, author]))
  return text
    .split(/(@[a-z0-9_]+)/)
    .filter(Boolean)
    .map((part) => ({ text: part, mentioned: byHandle.get(part) }))
}
