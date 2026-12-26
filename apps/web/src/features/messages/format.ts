import type { MessageView } from '@dreamer/core'
import { clockTime, dayOf, today } from '../../shared/dates'
import { kindNames } from './prepare-file'

export const clockLength = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

export const megabytes = (bytes: number) => `${Math.max(0.1, bytes / 1024 ** 2).toFixed(1)} MB`

export function shortTime(timestamp: string) {
  const day = dayOf(timestamp)
  if (day === today()) return clockTime(timestamp)
  const [year, month, date] = day.split('-').map(Number)
  return day.slice(0, 4) === today().slice(0, 4) ? `${month}/${date}` : `${year}/${month}/${date}`
}

export const onceName = '只能看一次的照片'

export function excerptOf({ text, attachment, is_mine }: MessageView) {
  const content = text || (attachment?.once ? onceName : attachment ? kindNames[attachment.kind] : '')
  return is_mine ? `你：${content}` : content
}

// The page of someone who left has no address any more.
export const hasPage = (handle: string) => !handle.startsWith('~')
