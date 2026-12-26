import {
  createLocalGateway,
  createUsecases,
  type AttachmentKind,
  type DreamInput,
  type DreamView,
  type SignInInput,
  type Store,
} from '@dreamer/core'
import { createMemoryCounters, createMemoryStore } from '@dreamer/storage/memory'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { useSession } from '../stores/session'

export function createLocalApp(store: Store = createMemoryStore()) {
  // Ends the previous session, which empties every cache.
  useSession.getState().close()
  let count = 0
  // Every record gets its own second, so lists keep the order in which things were made.
  const openedAt = Date.now()
  const now = () => new Date(openedAt + ++count * 1000)
  const files = new Set<string>()
  const attachments = new Map<string, AttachmentKind>()
  const usecases = createUsecases({
    store,
    counters: createMemoryCounters(),
    createId: () => `id-${++count}`,
    now,
    hasFile: async (url) => files.has(url),
    findAttachment: async (_userId, url) => {
      const kind = attachments.get(url)
      return kind ? { kind, size: 1000 } : null
    },
  })
  const ids = new Map<string, string>()
  const as = (name: string) => createLocalGateway(usecases, ids.get(name)!)

  // The handle is the name, and the email never contains it.
  async function register(name: string, input: Partial<SignInInput> = {}) {
    const user = await usecases.users.signIn({
      provider: 'google',
      subject: `google-${name}`,
      email: `mail-${ids.size}@example.com`,
      name,
      photoUrl: null,
      handle: name,
      acceptedTerms: true,
      ...input,
    })
    ids.set(name, user.id)
    return user
  }

  return {
    store,
    files,
    attachments,
    as,
    register,
    async signIn(name: string) {
      const user = await register(name)
      useSession.setState({ gateway: as(name) })
      useSession.getState().open(user)
      return user
    },
    signOut() {
      useSession.getState().close()
      useSession.setState({ gateway: createLocalGateway(usecases, null) })
    },
    async befriend(name: string, other: string) {
      await as(name).social.follow(other)
      await as(other).social.follow(name)
    },
    claim: (name: string, artworkId: string) => usecases.artworks.claim(ids.get(name)!, artworkId),
    startVideo: (name: string, artworkId: string) =>
      usecases.artworks.setSystemOperation(ids.get(name)!, artworkId, 'operations/1'),
    dream: (name: string, input: Partial<DreamInput> = {}): Promise<DreamView> =>
      as(name).dreams.create({ date: '2026-12-01', description: '海底的月亮', visibility: 'public', ...input }),
  }
}

export function renderAt(path: string, page: ReactNode) {
  const router = createMemoryRouter([{ path: '*', element: page }], { initialEntries: [path] })
  return { ...render(<RouterProvider router={router} />), router }
}
