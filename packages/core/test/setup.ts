import { expect } from 'vitest'
import { createMemoryCounters, createMemoryStore } from '../../storage/src/memory'
import {
  createUsecases,
  save,
  type Artwork,
  type ArtworkInput,
  type AttachmentKind,
  type Dependencies,
  type DomainErrorCode,
  type Dream,
  type Signal,
  type SignInInput,
} from '../src'

export const OWNER = 'user-owner'
export const OTHER = 'user-other'
export const ADMIN = 'user-keeper'

export const google = (name: string, fields: Partial<SignInInput> = {}): SignInInput => ({
  provider: 'google',
  subject: `google-${name}`,
  email: `${name}@example.com`,
  name,
  photoUrl: null,
  ...fields,
})

export const rejects = (promise: Promise<unknown>, code: DomainErrorCode) =>
  expect(promise).rejects.toMatchObject({ name: 'DomainError', code })

export async function setup(overrides: Partial<Dependencies> = {}) {
  let sequence = 0
  let nextId = ''
  const clock = { now: '2026-08-10T04:00:00.000Z' }
  const store = createMemoryStore()
  const avatars = new Set<string>()
  const files = new Set<string>()
  const attachments = new Map<string, { kind: AttachmentKind; size: number }>()
  const signals: (Signal & { to: string })[] = []
  const counters = createMemoryCounters()
  const app = createUsecases({
    store,
    counters,
    isOwnAvatar: async (userId, url) => avatars.has(`${userId} ${url}`),
    hasFile: async (url) => files.has(url),
    findAttachment: async (userId, url) => attachments.get(`${userId} ${url}`) ?? null,
    notify: (to, signal) => signals.push({ to, ...signal }),
    createId: () => {
      const id = nextId || `id-${String(++sequence).padStart(4, '0')}`
      nextId = ''
      return id
    },
    now: () => new Date(clock.now),
    ...overrides,
  })
  for (const id of [OWNER, OTHER, ADMIN]) {
    const handle = id.replace('user-', '')
    nextId = id
    await app.users.signIn(google(handle, { handle, acceptedTerms: true }))
  }
  await store.commit([save('users', { ...(await store.users.get(ADMIN))!, role: 'admin' })])

  const dream = (visibility: Dream['visibility'], date: string, viewer = OWNER) =>
    app.dreams.create(viewer, { date, description: `${visibility} dream`, visibility })
  const secret = await dream('private', '2026-08-01')
  const open = await dream('public', '2026-08-02')

  const begin = (input: Partial<ArtworkInput> = {}) =>
    app.artworks.begin(OWNER, { dreamId: open.id, kind: 'comic', mode: 'system', withCharacter: false, ...input })
  const draw = async (input: Partial<ArtworkInput> = {}) => {
    const { id } = await begin(input)
    await app.artworks.claim(OWNER, id)
    return id
  }
  const addArtwork = async (fields: Partial<Artwork>) => {
    const artwork: Artwork = {
      id: `art-${++sequence}`,
      dream_id: open.id,
      user_id: OWNER,
      kind: 'comic',
      status: 'done',
      url: '',
      mode: 'system',
      operation: '',
      with_character: false,
      model: '',
      options: {},
      created_at: clock.now,
      updated_at: clock.now,
      ...fields,
    }
    await store.commit([save('artworks', artwork)])
    return artwork
  }
  return { app, store, counters, clock, secret, open, dream, avatars, files, attachments, signals, begin, draw, addArtwork }
}

export type Fixture = Awaited<ReturnType<typeof setup>>
