import type { MessageBox } from '@dreamer/core'

export type MailTab = MessageBox | 'matches'

export const messagesAddress = (box: MessageBox, handle?: string) =>
  `/messages${handle ? `/${encodeURIComponent(handle)}` : ''}${box === 'requests' ? '?box=requests' : ''}`

// A handle never holds a hyphen, so this is nobody's conversation.
export const matchesAddress = (code?: string) => `/messages/dream-friends${code ? `/${encodeURIComponent(code)}` : ''}`

export const tabAddress = (tab: MailTab, handle?: string) =>
  tab === 'matches' ? matchesAddress() : messagesAddress(tab, handle)
