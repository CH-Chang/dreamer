import type { Artwork, AttachmentKind, Dream, Tie, User } from '../domain/entities'
import { DomainError } from '../domain/errors'
import { isHandle, normalizeHandle } from '../domain/handles'
import type { Counters } from '../ports/counters'
import type { Embed } from '../ports/embedder'
import type { Store } from '../ports/store'

export type Viewer = string | null

// Tells a person that something is new, never what it says.
export type Signal =
  | { type: 'message' | 'read' | 'unsend' | 'request' | 'follow'; handle: string }
  | { type: 'match'; code: string }

export interface Dependencies {
  store: Store
  counters: Counters
  createId: () => string
  now: () => Date
  // Tells whether this person uploaded the file to be the own picture.
  isOwnAvatar?: (userId: string, driveUrl: string) => Promise<boolean>
  // Answers null unless this person uploaded the file to send it in a message.
  findAttachment?: (userId: string, driveUrl: string) => Promise<{ kind: AttachmentKind; size: number } | null>
  notify?: (userId: string, signal: Signal) => void
  // Compares texts by meaning. Without it dreams are alike by their omens alone.
  embed?: Embed
  // Keeps work going after the answer. Without it the answer waits.
  runLater?: (work: Promise<unknown>) => void
  // Asks the Drive that holds the works.
  hasFile?: (driveUrl: string) => Promise<boolean>
  // The store belongs to one person, so nobody has to be an admin.
  isPersonal?: boolean
}

export type PublicAuthor = Pick<User, 'handle' | 'name' | 'avatar_url' | 'bio'>

const showsEmail = ({ name, email }: User) => email !== '' && name.toLowerCase().includes(email.toLowerCase())

export const toPublicAuthor = (user: User): PublicAuthor => ({
  handle: user.handle,
  name: !user.name.trim() || showsEmail(user) ? user.handle : user.name,
  avatar_url: user.avatar_url,
  bio: user.bio,
})

export async function readAuthors(store: Store, ids: string[]): Promise<Map<string, PublicAuthor>> {
  const users = await store.users.find({ where: { id: [...new Set(ids)] } })
  return new Map(users.map((user) => [user.id, toPublicAuthor(user)]))
}

export async function findByHandle(store: Store, value: string): Promise<User | null> {
  const handle = normalizeHandle(value)
  if (!isHandle(handle)) return null
  const [user] = await store.users.find({ where: { handle }, limit: 1 })
  return user ?? null
}

export const notFound = (label: string) => new DomainError('not-found', `找不到此${label}`)

export const forbidden = () => new DomainError('forbidden', '你沒有執行此操作的權限')

export function requireViewer(viewer: Viewer): string {
  if (!viewer) throw new DomainError('unauthenticated', '請先登入')
  return viewer
}

export async function requireUser(store: Store, viewer: Viewer): Promise<User> {
  const user = await store.users.get(requireViewer(viewer))
  if (!user) throw new DomainError('unauthenticated', '請先登入')
  return user
}

export async function requireAdmin(store: Store, viewer: Viewer): Promise<void> {
  if ((await requireUser(store, viewer)).role !== 'admin') throw forbidden()
}

export async function readTie(store: Store, viewer: Viewer, otherId: string): Promise<Tie | undefined> {
  if (!viewer || viewer === otherId) return undefined
  return (await store.ties.find({ where: { user_id: viewer, other_id: otherId }, limit: 1 }))[0]
}

// The people the viewer blocks, and those who block the viewer.
export async function readHiddenIds(store: Store, viewer: Viewer): Promise<string[]> {
  if (!viewer) return []
  return (await store.ties.find({ where: { user_id: viewer, is_hidden: true } })).map(({ other_id }) => other_id)
}

export const canViewDream = (viewer: Viewer, dream: Dream) => dream.visibility === 'public' || dream.user_id === viewer

export const canViewArtwork = (viewer: Viewer, { status, user_id }: Artwork) => status !== 'lost' || user_id === viewer

export async function requireViewableDream(store: Store, viewer: Viewer, id: string, label = '夢境'): Promise<Dream> {
  const dream = await store.dreams.get(id)
  if (!dream || !canViewDream(viewer, dream)) throw notFound(label)
  if ((await readTie(store, viewer, dream.user_id))?.is_hidden) throw notFound(label)
  return dream
}

export async function requireOwnDream(store: Store, viewer: Viewer, id: string): Promise<Dream> {
  const userId = requireViewer(viewer)
  const dream = await requireViewableDream(store, userId, id)
  if (dream.user_id !== userId) throw forbidden()
  return dream
}
