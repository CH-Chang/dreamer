import type { Attachment } from '@dreamer/core'
import { create } from 'zustand'
import { deleteMedia, uploadMedia } from '../../app/drive-files'
import { authorize, driveScope } from '../../app/google-access'
import { fetchConfig } from '../../app/server-gateway'
import { messageOf, NoticeError } from '../../shared/errors'
import { rememberMedia } from '../../shared/media/media-cache'
import { channelOf, refreshConversation, rememberMessage } from '../../stores/messages'
import { onAccountChange, viewerId } from '../../stores/session'
import { discardFile, type PreparedFile } from './prepare-file'

export interface Outgoing {
  clientId: string
  handle: string
  text: string
  file: PreparedFile | null
  phase: 'uploading' | 'sending' | 'failed'
  progress: number
  error: string | null
  created_at: string
}

interface Run {
  controller: AbortController
  url?: string
}

export const useOutbox = create<{ items: Outgoing[] }>()(() => ({ items: [] }))

const runs = new Map<string, Run>()
const turns = new Map<string, Promise<unknown>>()

const find = (clientId: string) => useOutbox.getState().items.find((item) => item.clientId === clientId)

const change = (clientId: string, fields: Partial<Outgoing>) =>
  useOutbox.setState(({ items }) => ({
    items: items.map((item) => (item.clientId === clientId ? { ...item, ...fields } : item)),
  }))

function drop(clientId: string) {
  discardFile(find(clientId)?.file ?? null)
  runs.delete(clientId)
  useOutbox.setState(({ items }) => ({ items: items.filter((item) => item.clientId !== clientId) }))
}

onAccountChange(() => {
  runs.forEach(({ controller }) => controller.abort())
  useOutbox.getState().items.forEach(({ clientId }) => drop(clientId))
  turns.clear()
})

const warnBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault()

useOutbox.subscribe(({ items }) => {
  if (items.length) window.addEventListener('beforeunload', warnBeforeLeaving)
  else window.removeEventListener('beforeunload', warnBeforeLeaving)
})

// Messages arrive in the order they were written, while a large file uploads beside them.
function inTurn<T>(handle: string, work: () => Promise<T>): Promise<T> {
  const next = (turns.get(handle) ?? Promise.resolve()).then(work)
  turns.set(
    handle,
    next.catch(() => undefined),
  )
  return next
}

async function upload(clientId: string, { blob, kind, name, width, height, seconds, once }: PreparedFile, run: Run) {
  const { signal } = run.controller
  run.url ??= await uploadMedia(blob, name, {
    kind: 'message',
    properties: { dreamerMessage: viewerId()! },
    signal,
    onProgress: (progress) => change(clientId, { progress }),
  })
  signal.throwIfAborted()
  if (once) return { kind, url: run.url, name, size: blob.size, once } satisfies Attachment
  rememberMedia(run.url, blob)
  if (kind === 'image') rememberMedia(`${run.url}?size=thumb`, blob)
  return { kind, url: run.url, name, size: blob.size, width, height, seconds } satisfies Attachment
}

// A server that does not know the choice would send the photo like any other.
async function requireOnce() {
  if (!(await fetchConfig()).viewOnce) throw new NoticeError('現在還不能傳只能看一次的照片，請稍後再試')
}

async function perform({ clientId, handle, text, file }: Outgoing) {
  const run: Run = { controller: new AbortController(), url: runs.get(clientId)?.url }
  const { signal } = run.controller
  runs.set(clientId, run)
  change(clientId, { phase: file ? 'uploading' : 'sending', progress: 0, error: null })
  try {
    const attachment = file && (await upload(clientId, file, run))
    change(clientId, { phase: 'sending' })
    const message = await inTurn(handle, async () => {
      if (file?.once) await requireOnce()
      signal.throwIfAborted()
      return channelOf(handle).send(clientId, text, attachment)
    })
    if (signal.aborted) return
    rememberMessage(handle, message)
    drop(clientId)
  } catch (error) {
    if (signal.aborted) return void (run.url && deleteMedia(run.url))
    change(clientId, { phase: 'failed', error: messageOf(error) })
    refreshConversation(handle)
  }
}

export async function sendMessage(handle: string, text: string, file: PreparedFile | null) {
  if (file) await authorize(driveScope)
  const outgoing: Outgoing = {
    clientId: crypto.randomUUID(),
    handle,
    text,
    file,
    phase: 'sending',
    progress: 0,
    error: null,
    created_at: new Date().toISOString(),
  }
  useOutbox.setState(({ items }) => ({ items: [...items, outgoing] }))
  void perform(outgoing)
}

export async function retryMessage(outgoing: Outgoing) {
  if (outgoing.file) await authorize(driveScope)
  if (find(outgoing.clientId)?.phase === 'failed') void perform(outgoing)
}

// An anonymous chat that became a conversation takes nothing more, so what failed there waits in the conversation.
export const moveFailed = (from: string, to: string) =>
  useOutbox.setState(({ items }) => ({
    items: items.map((item) =>
      item.handle === from && item.phase === 'failed' ? { ...item, handle: to, error: '還沒送出，請再試一次' } : item,
    ),
  }))

export function cancelUpload(clientId: string) {
  runs.get(clientId)?.controller.abort()
  drop(clientId)
}

// The answer to a message that did arrive may have been lost, and then its file is still needed.
export async function discardMessage({ clientId, handle }: Outgoing) {
  const url = runs.get(clientId)?.url
  drop(clientId)
  if (!url) return
  const latest = await channelOf(handle)
    .list()
    .catch(() => null)
  if (latest && !latest.items.some((message) => message.clientId === clientId)) await deleteMedia(url)
}
