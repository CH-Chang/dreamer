import type { Identity, Language, User } from '../domain/entities'
import { DomainError, handleTaken, identityTaken, needsConsent, needsTerms } from '../domain/errors'
import { HANDLE_CHANGE_DAYS, isHandle, normalizeHandle, suggestHandle } from '../domain/handles'
import { deletedSubject, pendingSubject, type VerifiedIdentity } from '../domain/identities'
import {
  applyPatch,
  isAiMode,
  isAvatarUrl,
  isDriveUrl,
  isGcpProject,
  isLanguage,
  isVisibility,
  MAX_BIO_LENGTH,
  requireHandle,
  requireString,
  requireText,
  requireValid,
  type Validators,
} from '../domain/validation'
import { remove, save, type Change } from '../ports/store'
import {
  findByHandle,
  notFound,
  requireUser,
  requireViewer,
  toPublicAuthor,
  type Dependencies,
  type PublicAuthor,
  type Viewer,
} from './context'
import { findPerson, toRelation, type Relation } from './people'

export interface Author extends PublicAuthor {
  public_dreams: number
  followers: number
  following: number
  // Null when signed out or oneself.
  relation: Relation | null
}

export type IdentityView = Pick<Identity, 'id' | 'provider' | 'email' | 'created_at'>

export type UserPatch = Partial<Omit<User, 'id' | 'email' | 'role' | 'handle_changed_at' | 'consented_at' | 'created_at'>>

export interface SignInInput extends VerifiedIdentity {
  provider: string
  handle?: string
  language?: Language
  acceptedTerms?: boolean
}

const HANDLE_CHANGE_MS = HANDLE_CHANGE_DAYS * 86_400_000

const validators: Validators<User> = {
  handle: requireHandle,
  name: (value) => requireText(value, '名稱'),
  avatar_url: (value) => requireValid(value, isAvatarUrl, '大頭照'),
  bio: (value) => requireString(value, '自我介紹', MAX_BIO_LENGTH),
  default_visibility: (value) => requireValid(value, isVisibility, '預設公開設定'),
  language: (value) => requireValid(value, isLanguage, '語言'),
  ai_mode: (value) => requireValid(value, isAiMode, 'AI 模式'),
  custom_gcp_project_id: (value) => (value === '' ? '' : requireValid(value, isGcpProject, 'GCP 專案')),
}

export function createUserUsecases({ store, createId, now, isOwnAvatar }: Dependencies) {
  const findIdentity = async (provider: string, subject: string): Promise<Identity | undefined> =>
    (await store.identities.find({ where: { provider, subject }, limit: 1 }))[0]

  const createIdentity = (user_id: string, provider: string, { subject, email }: VerifiedIdentity): Identity => ({
    id: createId(),
    user_id,
    provider,
    subject,
    email: email ?? '',
    created_at: now().toISOString(),
  })

  const signInExisting = async ({ provider, subject, email, acceptedTerms }: SignInInput): Promise<User | null> => {
    const identity =
      (await findIdentity(provider, subject)) ??
      (provider === 'google' && email ? await findIdentity(provider, pendingSubject(email)) : undefined)
    const user = identity && (await store.users.get(identity.user_id))
    if (!user) return null
    if (!user.consented_at && !acceptedTerms) throw needsConsent()

    const changes: Change[] = []
    const address = email ?? identity.email
    const updated = {
      ...user,
      email: user.email === identity.email ? address : user.email,
      handle: user.handle || suggestHandle(),
      consented_at: user.consented_at || now().toISOString(),
    }
    if (updated.email !== user.email || updated.handle !== user.handle || !user.consented_at) changes.push(save('users', updated))
    if (identity.subject !== subject || identity.email !== address) {
      changes.push(save('identities', { ...identity, subject, email: address }))
    }
    await store.commit(changes)
    return updated
  }

  const isHandleFree = async (viewer: Viewer, value: string): Promise<boolean> => {
    if (!isHandle(normalizeHandle(value))) return false
    const owner = await findByHandle(store, value)
    return !owner || owner.id === viewer
  }

  return {
    async signIn(input: SignInInput): Promise<User> {
      const existing = await signInExisting(input)
      if (existing) return existing
      const { provider, subject, email, name, photoUrl, language = 'zh-TW' } = input
      if (!input.acceptedTerms) throw needsTerms()

      const former = await findIdentity(provider, await deletedSubject(provider, subject))
      const marks = former ? await store.identities.keys({ where: { user_id: former.user_id } }) : []
      const created_at = now().toISOString()
      const handle = input.handle === undefined ? suggestHandle() : requireHandle(input.handle)
      const user: User = {
        id: former?.user_id ?? createId(),
        email: email ?? '',
        handle,
        handle_changed_at: '',
        name: name.trim() || handle,
        avatar_url: isAvatarUrl(photoUrl) ? photoUrl : '',
        bio: '',
        default_visibility: 'public',
        role: 'user',
        language: requireValid(language, isLanguage, '語言'),
        ai_mode: 'system',
        custom_gcp_project_id: '',
        consented_at: created_at,
        created_at,
      }
      try {
        await store.commit([
          save('users', user),
          save('identities', createIdentity(user.id, provider, input)),
          ...marks.map((key) => remove('identities', key)),
        ])
      } catch (error) {
        const winner = error instanceof DomainError && (await signInExisting(input))
        if (winner) return winner
        throw error
      }
      return user
    },

    async listIdentities(viewer: Viewer): Promise<IdentityView[]> {
      const identities = await store.identities.find({
        where: { user_id: requireViewer(viewer) },
        orderBy: { field: 'created_at', direction: 'asc' },
      })
      return identities.map(({ id, provider, email, created_at }) => ({ id, provider, email, created_at }))
    },

    async linkIdentity(viewer: Viewer, provider: string, identity: VerifiedIdentity): Promise<void> {
      const user = await requireUser(store, viewer)
      const linked = await findIdentity(provider, identity.subject)
      if (linked?.user_id === user.id) return
      if (linked) throw identityTaken()
      await store.commit([save('identities', createIdentity(user.id, provider, identity))])
    },

    async unlinkIdentity(viewer: Viewer, id: string): Promise<void> {
      const keys = await store.identities.keys({ where: { user_id: requireViewer(viewer) } })
      if (!keys.includes(id)) throw notFound('登入方式')
      if (keys.length === 1) throw new DomainError('conflict', '至少要保留一種登入方式', 'last_identity')
      await store.commit([remove('identities', id)])
    },

    isHandleFree,

    profile: async (viewer: Viewer): Promise<User | null> => (viewer ? store.users.get(viewer) : null),

    async author(viewer: Viewer, handle: string): Promise<Author | null> {
      const found = await findPerson(store, viewer, handle)
      if (!found) return null
      const { user, tie } = found
      const [public_dreams, followers, following] = await Promise.all([
        tie?.is_hidden ? 0 : store.dreams.count({ where: { user_id: user.id, visibility: 'public' } }),
        store.ties.count({ where: { other_id: user.id, follows: true } }),
        store.ties.count({ where: { user_id: user.id, follows: true } }),
      ])
      const relation = viewer && viewer !== user.id ? toRelation(tie) : null
      return { ...toPublicAuthor(user), public_dreams, followers, following, relation }
    },

    async update(viewer: Viewer, patch: UserPatch): Promise<User> {
      const current = await requireUser(store, viewer)
      const user = applyPatch(current, patch, validators)
      const { avatar_url } = user
      if (avatar_url !== current.avatar_url && isDriveUrl(avatar_url) && isOwnAvatar && !(await isOwnAvatar(user.id, avatar_url))) {
        throw new DomainError('invalid', '這張圖片不是為你的大頭照上傳的')
      }
      if (user.handle !== current.handle) {
        const time = now()
        if (time.getTime() - Date.parse(current.handle_changed_at) < HANDLE_CHANGE_MS) {
          throw new DomainError('conflict', `ID 每 ${HANDLE_CHANGE_DAYS} 天只能更改一次`, 'handle_locked')
        }
        if (!(await isHandleFree(viewer, user.handle))) throw handleTaken()
        user.handle_changed_at = time.toISOString()
      }
      await store.commit([save('users', user)])
      return user
    },
  }
}
