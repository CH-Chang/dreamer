import type { Signal } from '@dreamer/core'

export interface Realtime {
  connect(userId: string, request: Request): Promise<Response>
  signal(userId: string, signal: Signal): Promise<void>
  close(userId: string): Promise<void>
}

export interface InboxNamespace {
  idFromName(name: string): unknown
  get(id: unknown): { fetch(request: Request): Promise<Response> }
}

export function createRealtime(inboxes: InboxNamespace): Realtime {
  const ask = (userId: string, request: Request) => inboxes.get(inboxes.idFromName(userId)).fetch(request)
  const send = async (userId: string, method: string, body?: string) => {
    const response = await ask(userId, new Request('https://inbox/', { method, body }))
    if (!response.ok) throw new Error(`Inbox responded with ${response.status}`)
  }
  return {
    connect: ask,
    signal: (userId, signal) => send(userId, 'POST', JSON.stringify(signal)),
    close: (userId) => send(userId, 'DELETE'),
  }
}
