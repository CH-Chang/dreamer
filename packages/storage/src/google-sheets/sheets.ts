import {
  DEFAULT_LIMITS,
  DomainError,
  pendingSubject,
  type ArtworkKind,
  type Entities,
  type EntityName,
  type Identity,
  type User,
} from '@dreamer/core'

const maxCellLength = 50_000

type ReadCell = (header: string) => string

interface Codec {
  decode(cell: string, read: ReadCell): unknown
  encode(value: never): string
}

const text = { decode: (cell: string) => cell, encode: (value: string) => value }
const nullable = { decode: (cell: string) => cell || null, encode: (value: string | null) => value ?? '' }
const number = { decode: (cell: string) => Number(cell) || 0, encode: String }
const flag = {
  decode: (cell: string) => cell.toUpperCase() === 'TRUE',
  encode: (value: boolean) => (value ? 'TRUE' : 'FALSE'),
}
const mode = {
  decode: (cell: string) => (cell === 'custom' ? 'custom' : 'system'),
  encode: (value: string) => (value === 'custom' ? value : ''),
}
const role = { ...text, decode: (cell: string) => (cell === 'admin' ? 'admin' : 'user') }
const language = { ...text, decode: (cell: string) => cell || 'zh-TW' }
const visibility = { ...text, decode: (cell: string) => (cell === '' || cell === 'public' ? 'public' : 'private') }
const defaultVisibility = {
  decode: (cell: string) => (cell === 'private' ? 'private' : 'public'),
  encode: (value: string) => (value === 'private' ? value : ''),
}
const dreamKind = {
  decode: (cell: string) => (cell === 'nap' ? 'nap' : 'night'),
  encode: (value: string) => (value === 'nap' ? value : ''),
}
const targetType = { ...text, decode: (cell: string) => cell || 'dream' }
const status = {
  ...text,
  decode: (cell: string) => (['done', 'failed', 'lost'].includes(cell) ? cell : 'generating'),
}

const date = {
  ...text,
  decode(cell: string) {
    // Older rows hold real date cells, formatted by the spreadsheet locale.
    const parts = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(cell)
    return parts ? [parts[1], parts[2].padStart(2, '0'), parts[3].padStart(2, '0')].join('-') : cell
  },
}

function parseJson(cell: string): unknown {
  let value: unknown = cell
  // Older updates JSON-encoded a cell again each time.
  while (typeof value === 'string') {
    try {
      value = JSON.parse(value)
    } catch {
      return null
    }
  }
  return value
}

const list = {
  decode(cell: string) {
    const value = parseJson(cell)
    return Array.isArray(value) ? value : []
  },
  encode: (value: string[]) => JSON.stringify(value),
}

const options = {
  decode: (cell: string) => parseJson(cell) ?? {},
  encode: (value: object) => (Object.keys(value).length ? JSON.stringify(value) : ''),
}

const nullableJson = {
  decode: (cell: string) => parseJson(cell),
  encode: (value: object | null) => (value ? JSON.stringify(value) : ''),
}

const changes = { decode: (cell: string) => parseJson(cell) ?? {}, encode: JSON.stringify }

// A limit of 0 blocks everyone, so an unreadable limit becomes the default.
const limit = (field: 'daily_limit' | 'monthly_limit') => ({
  decode: (cell: string, read: ReadCell) =>
    isLimit(cell) ? Number(cell) : DEFAULT_LIMITS[read('type') === 'comic' ? 'comic' : 'video'][field],
  encode: String,
})

export const isLimit = (cell: string) => cell !== '' && Number.isFinite(Number(cell))

type Column<Field = string> = readonly [header: string, field: Field, codec: Codec]

export interface Sheet {
  collection: EntityName
  columns: readonly Column[]
  constants?: Record<string, unknown>
}

// Rows from before user ids know a user by email, so that email is the id.
const userId = { ...text, decode: (cell: string, read: ReadCell) => cell || read('email') }
const owner = ['email', 'user_id', text] as const

const sheet = <K extends EntityName>(
  collection: K,
  columns: readonly Column<keyof Entities[K] & string>[],
  constants?: Partial<Entities[K]>,
): Sheet => ({ collection, columns, constants })

const artworks = (kind: ArtworkKind, urlHeader: string) =>
  sheet(
    'artworks',
    [
      ['id', 'id', text],
      ['dream_id', 'dream_id', text],
      owner,
      ['status', 'status', status],
      [urlHeader, 'url', text],
      ['with_character', 'with_character', flag],
      ['created_at', 'created_at', text],
      ['updated_at', 'updated_at', text],
      ['mode', 'mode', mode],
      ['operation', 'operation', text],
      ['model', 'model', text],
      ['options', 'options', options],
    ],
    { kind },
  )

export const sheets = {
  users: sheet('users', [
    ['email', 'email', text],
    ['name', 'name', text],
    ['avatar_url', 'avatar_url', text],
    ['role', 'role', role],
    ['created_at', 'created_at', text],
    ['language', 'language', language],
    ['ai_mode', 'ai_mode', mode],
    ['custom_gcp_project_id', 'custom_gcp_project_id', text],
    ['id', 'id', userId],
    ['handle', 'handle', text],
    ['handle_changed_at', 'handle_changed_at', text],
    ['bio', 'bio', text],
    ['default_visibility', 'default_visibility', defaultVisibility],
    ['consented_at', 'consented_at', text],
  ]),
  categories: sheet('categories', [
    ['id', 'id', text],
    ['name', 'name', text],
    ['color', 'color', text],
    ['icon', 'icon', text],
    owner,
    ['sort_order', 'sort_order', number],
    ['created_at', 'created_at', text],
  ]),
  dreams: sheet('dreams', [
    ['id', 'id', text],
    owner,
    ['date', 'date', date],
    ['description', 'description', text],
    ['title', 'title', text],
    ['tags', 'tags', list],
    ['visibility', 'visibility', visibility],
    ['title_candidates', 'title_candidates', list],
    ['created_at', 'created_at', text],
    ['updated_at', 'updated_at', text],
    ['kind', 'kind', dreamKind],
  ]),
  edit_logs: sheet('editLogs', [
    ['id', 'id', text],
    ['dream_id', 'dream_id', text],
    ['edited_at', 'created_at', text],
    ['changes', 'changes', changes],
    ['created_at', 'created_at', text],
  ]),
  videos: artworks('video', 'video_url'),
  comics: artworks('comic', 'image_url'),
  rate_limits: sheet('rateLimits', [
    ['id', 'id', text],
    ['type', 'type', text],
    ['scope', 'scope', text],
    ['daily_limit', 'daily_limit', limit('daily_limit')],
    ['monthly_limit', 'monthly_limit', limit('monthly_limit')],
    ['created_at', 'created_at', text],
    ['updated_at', 'updated_at', text],
  ]),
  comments: sheet('comments', [
    ['id', 'id', text],
    ['dream_id', 'dream_id', text],
    ['target_type', 'target_type', targetType],
    ['target_id', 'target_id', text],
    owner,
    ['content', 'content', text],
    ['parent_id', 'parent_id', nullable],
    ['mentions', 'mentions', list],
    ['created_at', 'created_at', text],
    ['updated_at', 'updated_at', text],
  ]),
  identities: sheet('identities', [
    ['id', 'id', text],
    ['user_id', 'user_id', text],
    ['provider', 'provider', text],
    ['subject', 'subject', text],
    ['email', 'email', text],
    ['created_at', 'created_at', text],
  ]),
  settings: sheet('settings', [
    ['id', 'id', text],
    ['model', 'model', text],
    ['options', 'options', options],
    ['updated_at', 'updated_at', text],
  ]),
  ties: sheet('ties', [
    ['id', 'id', text],
    ['user_id', 'user_id', text],
    ['other_id', 'other_id', text],
    ['follows', 'follows', flag],
    ['followed_by', 'followed_by', flag],
    ['blocks', 'blocks', flag],
    ['blocked_by', 'blocked_by', flag],
    ['is_hidden', 'is_hidden', flag],
    ['followed_at', 'followed_at', text],
    ['hidden_at', 'hidden_at', text],
  ]),
  conversations: sheet('conversations', [
    ['id', 'id', text],
    ['thread_id', 'thread_id', text],
    ['user_id', 'user_id', text],
    ['other_id', 'other_id', text],
    ['state', 'state', text],
    ['box', 'box', text],
    ['is_blocked', 'is_blocked', flag],
    ['unread', 'unread', number],
    ['last_message_id', 'last_message_id', text],
    ['last_at', 'last_at', text],
    ['read_at', 'read_at', text],
    ['read_up_to', 'read_up_to', text],
    ['visible_from', 'visible_from', text],
  ]),
  messages: sheet('messages', [
    ['id', 'id', text],
    ['thread_id', 'thread_id', text],
    ['user_id', 'user_id', text],
    ['client_id', 'client_id', text],
    ['text', 'text', text],
    ['url', 'url', text],
    ['attachment', 'attachment', nullableJson],
    ['created_at', 'created_at', text],
    ['once', 'once', flag],
    ['opened_at', 'opened_at', text],
    ['opened_by', 'opened_by', text],
  ]),
  reports: sheet('reports', [
    ['id', 'id', text],
    ['user_id', 'user_id', text],
    ['reported_id', 'reported_id', text],
    ['type', 'type', text],
    ['reason', 'reason', text],
    ['note', 'note', text],
    ['message', 'message', nullableJson],
    ['comment', 'comment', nullableJson],
    ['created_at', 'created_at', text],
  ]),
  match_profiles: sheet('matchProfiles', [
    ['id', 'id', text],
    ['gender', 'gender', text],
    ['birth_year', 'birth_year', number],
    ['region', 'region', text],
    ['fits', 'fits', list],
    ['regions', 'regions', list],
    ['min_age', 'min_age', number],
    ['max_age', 'max_age', number],
    ['dreams', 'dreams', number],
    ['omens', 'omens', list],
    ['signs', 'signs', text],
    ['starts_on', 'starts_on', text],
    ['seen_on', 'seen_on', text],
    ['gender_changed_at', 'gender_changed_at', text],
    ['joined_at', 'joined_at', text],
  ]),
  match_traits: sheet('matchTraits', [
    ['id', 'id', text],
    ['user_id', 'user_id', text],
    ['date', 'date', text],
    ['omens', 'omens', list],
    ['signs', 'signs', text],
    ['updated_at', 'updated_at', text],
  ]),
  match_lists: sheet('matchLists', [
    ['id', 'id', text],
    ['day', 'day', text],
    ['items', 'items', list],
  ]),
  matches: sheet('matches', [
    ['id', 'id', text],
    ['code', 'code', text],
    ['seed', 'seed', text],
    ['user_id', 'user_id', text],
    ['other_id', 'other_id', text],
    ['state', 'state', text],
    ['likeness', 'likeness', text],
    ['omens', 'omens', list],
    ['dream_id', 'dream_id', text],
    ['other_dream_id', 'other_dream_id', text],
    ['blocks', 'blocks', flag],
    ['has_written', 'has_written', flag],
    ['exchanges', 'exchanges', number],
    ['wants_reveal', 'wants_reveal', flag],
    ['other_wants_reveal', 'other_wants_reveal', flag],
    ['unread', 'unread', number],
    ['last_message_id', 'last_message_id', text],
    ['last_at', 'last_at', text],
    ['read_at', 'read_at', text],
    ['read_up_to', 'read_up_to', text],
  ]),
  securities: sheet('securities', [
    ['id', 'id', text],
    ['two_step', 'two_step', flag],
    ['totp_secret', 'totp_secret', text],
    ['recovery_codes', 'recovery_codes', list],
    ['updated_at', 'updated_at', text],
  ]),
  passkeys: sheet('passkeys', [
    ['id', 'id', text],
    ['user_id', 'user_id', text],
    ['public_key', 'public_key', text],
    ['counter', 'counter', number],
    ['transports', 'transports', list],
    ['name', 'name', text],
    ['backed_up', 'backed_up', flag],
    ['created_at', 'created_at', text],
    ['used_at', 'used_at', text],
  ]),
}

export type SheetTitle = keyof typeof sheets
export type Entity = Record<string, unknown>

export interface SheetRow {
  index: number
  key: string
  entity: Entity
  read: ReadCell
}

export const sheetTitles = Object.keys(sheets) as SheetTitle[]

// A diary of one person has nobody to follow, write to or be matched with, and no server to sign in to.
const sharedTitles: SheetTitle[] = [
  'ties',
  'conversations',
  'messages',
  'reports',
  'match_profiles',
  'match_traits',
  'match_lists',
  'matches',
  'securities',
  'passkeys',
]
export const diaryTitles = sheetTitles.filter((title) => !sharedTitles.includes(title))

export const headersOf = (values: string[][]) => (values[0] ?? []).map((header) => header.trim())

export function readRows(title: SheetTitle, values: string[][]): SheetRow[] {
  if (!values.length) return []
  const { collection, columns, constants } = sheets[title]
  const keyHeaders = collection === 'users' ? ['id', 'email'] : ['id']
  const positions = new Map(headersOf(values).map((header, index) => [header, index]))
  if (!keyHeaders.some((header) => positions.has(header))) throw new Error(`Sheet ${title} has no "id" column`)

  return values.flatMap((row, index) => {
    const read = (header: string) => row[positions.get(header) ?? -1]?.trim() ?? ''
    const key = keyHeaders.map(read).find(Boolean)
    if (!index || !key) return []
    const entity: Entity = { ...constants }
    for (const [header, field, codec] of columns) {
      const cell = read(header)
      if (cell || !(field in entity)) entity[field] = codec.decode(cell, read)
    }
    return [{ index, key, entity, read }]
  })
}

export function findPendingIdentities(users: User[], identities: Identity[]): Identity[] {
  const linked = new Set(identities.map(({ user_id }) => user_id))
  return users
    .filter(({ id, email }) => email && !linked.has(id))
    .map(({ id, email, created_at }) => ({
      id: `google:${id}`,
      user_id: id,
      provider: 'google',
      subject: pendingSubject(email),
      email,
      created_at,
    }))
}

export function encodeField([header, field, codec]: Column, entity: Entity): string {
  const cell = codec.encode(entity[field] as never)
  if (cell.length > maxCellLength) throw new DomainError('invalid', `欄位 ${header} 超過 50,000 字元上限`)
  return cell
}
