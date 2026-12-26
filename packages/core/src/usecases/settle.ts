import { changedMeanwhile, DomainError } from '../domain/errors'
import { save, swap, type Change, type Entities, type EntityName, type Replacement, type Store, type Stored } from '../ports/store'

const ATTEMPTS = 8

type Write = Replacement | Change

export const put = <K extends EntityName>(collection: K, before: Entities[K] | undefined, after: Entities[K]): Write =>
  before ? swap(collection, before, after) : save(collection, after)

// Resolves to false, and changes nothing, when someone else wrote to the same rows first.
export async function tryWrite(store: Store, writes: Write[], expected?: Stored[]): Promise<boolean> {
  const replacements = writes.filter((write) => 'before' in write)
  const changes = writes.filter((write): write is Change => !('before' in write))
  try {
    if (replacements.length) return await store.replace(replacements, changes)
    await store.commit(changes, expected)
    return true
  } catch (error) {
    if (error instanceof DomainError && error.reason === 'changed') return false
    throw error
  }
}

// Starts over from fresh rows while an attempt answers undefined.
export async function settle<T>(attempt: () => Promise<T | undefined>): Promise<T> {
  for (let count = 0; count < ATTEMPTS; count++) {
    const result = await attempt()
    if (result !== undefined) return result
  }
  throw changedMeanwhile()
}
