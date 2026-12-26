import {
  changedMeanwhile,
  save,
  type Change,
  type Entities,
  type EntityName,
  type Filter,
  type GroupKey,
  type Query,
  type Repository,
  type Store,
  type Stored,
} from '@dreamer/core'
import { assertUnique } from '../unique'
import { runQuery } from './query'

class MemoryRepository<T extends { id: string }> implements Repository<T> {
  readonly rows = new Map<string, T>()

  async get(key: string) {
    return structuredClone(this.rows.get(key) ?? null)
  }

  async find(query?: Query<T>) {
    return structuredClone(runQuery(this.rows.values(), query))
  }

  async keys(filter?: Filter<T>) {
    return runQuery(this.rows.values(), filter).map(({ id }) => id)
  }

  async count(filter?: Filter<T>) {
    return runQuery(this.rows.values(), filter).length
  }

  async countBy(field: GroupKey<T>, filter?: Filter<T>) {
    const counts = new Map<string, number>()
    for (const row of runQuery(this.rows.values(), filter)) {
      for (const value of [row[field]].flat() as string[]) counts.set(value, (counts.get(value) ?? 0) + 1)
    }
    return counts
  }
}

const repository = <K extends EntityName>() => new MemoryRepository<Entities[K]>()

export function createCollections() {
  const repositories = {
    users: repository<'users'>(),
    identities: repository<'identities'>(),
    dreams: repository<'dreams'>(),
    categories: repository<'categories'>(),
    artworks: repository<'artworks'>(),
    comments: repository<'comments'>(),
    editLogs: repository<'editLogs'>(),
    rateLimits: repository<'rateLimits'>(),
    settings: repository<'settings'>(),
    ties: repository<'ties'>(),
    conversations: repository<'conversations'>(),
    messages: repository<'messages'>(),
    reports: repository<'reports'>(),
    matchProfiles: repository<'matchProfiles'>(),
    matchTraits: repository<'matchTraits'>(),
    matchLists: repository<'matchLists'>(),
    matches: repository<'matches'>(),
    securities: repository<'securities'>(),
    passkeys: repository<'passkeys'>(),
  }

  const apply = (changes: readonly Change[]) => {
    for (const change of structuredClone(changes)) {
      const { rows } = repositories[change.collection] as unknown as MemoryRepository<{ id: string }>
      if (change.type === 'save') rows.set(change.entity.id, change.entity)
      else rows.delete(change.key)
    }
  }

  return { repositories, apply }
}

export function createMemoryStore(): Store {
  const { repositories, apply } = createCollections()
  const isStored = (collection: EntityName, entity: { id: string }) =>
    JSON.stringify(repositories[collection].rows.get(entity.id)) === JSON.stringify(entity)
  const commit = async (changes: readonly Change[], expected: readonly Stored[] = []) => {
    if (!expected.every(({ collection, entity }) => isStored(collection, entity))) throw changedMeanwhile()
    assertUnique(changes, (collection) => repositories[collection].rows.values())
    apply(changes)
  }
  return {
    ...repositories,
    commit,
    async replace(replacements, changes = []) {
      const isUnchanged = replacements.every(({ collection, before }) => isStored(collection, before))
      if (isUnchanged) await commit([...replacements.map(({ collection, after }) => save(collection, after)), ...changes])
      return isUnchanged
    },
  }
}
