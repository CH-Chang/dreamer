import type { Artwork, Category, Comment, Dream, EditLog, Identity, RateLimit, Setting, User } from '../domain/entities'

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
}

export type EntityName = keyof Entities

type Scalar = string | number | boolean | null
type ScalarKey<T> = { [K in keyof T]-?: T[K] extends Scalar ? K : never }[keyof T] & string

export type GroupKey<T> = { [K in keyof T]-?: T[K] extends string | string[] ? K : never }[keyof T] & string

export interface Filter<T> {
  where?: { [K in ScalarKey<T>]?: T[K] | readonly T[K][] }
  range?: { field: ScalarKey<T>; from?: string; to?: string }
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

export type Store = { readonly [K in EntityName]: Repository<Entities[K]> } & {
  commit(changes: readonly Change[]): Promise<void>
  // Resolves to false, and changes nothing, when the stored entity is no longer the one before.
  replace<K extends EntityName>(collection: K, before: Entities[K], after: Entities[K]): Promise<boolean>
}

export const save = <K extends EntityName>(collection: K, entity: Entities[K]) =>
  ({ type: 'save', collection, entity }) as Change

export const remove = (collection: EntityName, key: string): Change => ({ type: 'remove', collection, key })
