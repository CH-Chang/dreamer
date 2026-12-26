import type {
  Artwork,
  Category,
  Comment,
  Conversation,
  Dream,
  EditLog,
  Identity,
  Match,
  MatchList,
  MatchDetails,
  MatchTraits,
  Message,
  Passkey,
  RateLimit,
  Report,
  Security,
  Setting,
  Tie,
  User,
} from '../domain/entities'

export interface Entities {
  users: User
  identities: Identity
  dreams: Dream
  categories: Category
  artworks: Artwork
  comments: Comment
  editLogs: EditLog
  rateLimits: RateLimit
  settings: Setting
  ties: Tie
  conversations: Conversation
  messages: Message
  reports: Report
  matchProfiles: MatchDetails
  matchTraits: MatchTraits
  matchLists: MatchList
  matches: Match
  securities: Security
  passkeys: Passkey
}

export type EntityName = keyof Entities

type Scalar = string | number | boolean | null
type ScalarKey<T> = { [K in keyof T]-?: T[K] extends Scalar ? K : never }[keyof T] & string

type ListKey<T> = { [K in keyof T]-?: T[K] extends string[] ? K : never }[keyof T] & string

export interface Range<T> {
  field: ScalarKey<T>
  from?: string | number
  to?: string | number
}

export type GroupKey<T> = { [K in keyof T]-?: T[K] extends string | string[] ? K : never }[keyof T] & string

export interface Filter<T> {
  where?: { [K in ScalarKey<T>]?: T[K] | readonly T[K][] }
  range?: Range<T> | readonly Range<T>[]
  // Lists that have at least one of these values.
  overlaps?: { [K in ListKey<T>]?: readonly string[] }
  without?: { field: ScalarKey<T>; values: readonly string[] }
}

export interface Query<T> extends Filter<T> {
  orderBy?: { field: ScalarKey<T>; direction: 'asc' | 'desc' }
  after?: { value: string | number; key: string }
  limit?: number
}

export interface Repository<T> {
  get(key: string): Promise<T | null>
  find(query?: Query<T>): Promise<T[]>
  keys(filter?: Filter<T>): Promise<string[]>
  count(filter?: Filter<T>): Promise<number>
  // Rows per value of a field, or per element when the field is a list.
  countBy(field: GroupKey<T>, filter?: Filter<T>): Promise<Map<string, number>>
}

export type Change = {
  [K in EntityName]:
    | { type: 'save'; collection: K; entity: Entities[K] }
    | { type: 'remove'; collection: K; key: string }
}[EntityName]

export type Saving = Extract<Change, { type: 'save' }>

export type Stored = { [K in EntityName]: { collection: K; entity: Entities[K] } }[EntityName]

export type Replacement = {
  [K in EntityName]: { collection: K; before: Entities[K]; after: Entities[K] }
}[EntityName]

export type Store = { readonly [K in EntityName]: Repository<Entities[K]> } & {
  // Throws "changed", and changes nothing, when one of the expected entities is no longer stored as given.
  commit(changes: readonly Change[], expected?: readonly Stored[]): Promise<void>
  // Resolves to false, and changes nothing, when one of the stored entities is no longer the one before.
  replace(replacements: readonly Replacement[], changes?: readonly Change[]): Promise<boolean>
}

export const save = <K extends EntityName>(collection: K, entity: Entities[K]) =>
  ({ type: 'save', collection, entity }) as Saving

export const stored = <K extends EntityName>(collection: K, entities: Entities[K][]) =>
  entities.map((entity) => ({ collection, entity }) as Stored)

export const swap = <K extends EntityName>(collection: K, before: Entities[K], after: Entities[K]) =>
  ({ collection, before, after }) as Replacement

export const remove = (collection: EntityName, key: string): Change => ({ type: 'remove', collection, key })
