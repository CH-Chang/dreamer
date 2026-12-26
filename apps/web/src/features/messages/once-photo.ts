import { DomainError } from '@dreamer/core'
import { fetchServer } from '../../app/server-gateway'
import { refreshConversation } from '../../stores/messages'
import { gateway } from '../../stores/session'
import { coverScreen, uncoverScreen } from './screen-cover'

const READABLE_MS = 60_000
const PAUSE_MS = 1000

async function read(driveUrl: string, signal: AbortSignal): Promise<Blob> {
  const until = Date.now() + READABLE_MS
  while (Date.now() < until) {
    try {
      const response = await fetchServer(`media/${driveUrl.replace('drive://', '')}`, { method: 'GET', signal })
      return await response.blob()
    } catch (error) {
      if (signal.aborted || error instanceof DomainError) throw error
    }
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
    signal.throwIfAborted()
  }
  throw new DomainError('not-found', '照片來不及載入，已經不能再看')
}

// Gives the address of a photo that stays in memory until the signal ends it.
export async function openPhoto(id: string, handle: string, signal: AbortSignal): Promise<string> {
  signal.addEventListener('abort', uncoverScreen, { once: true })
  await coverScreen()
  signal.throwIfAborted()
  const { url } = await gateway()
    .messages.openOnce(id)
    .finally(() => refreshConversation(handle))
  signal.throwIfAborted()
  const blob = await read(url, signal)
  signal.throwIfAborted()
  const src = URL.createObjectURL(blob)
  signal.addEventListener('abort', () => URL.revokeObjectURL(src), { once: true })
  return src
}
