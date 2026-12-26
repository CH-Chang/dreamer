import { changedMeanwhile, handleTaken, identityTaken, type Change, type DomainError, type EntityName } from '@dreamer/core'

type Row = Record<string, unknown>

export const uniqueRules: { collection: EntityName; fields: string[]; taken: () => DomainError }[] = [
  { collection: 'users', fields: ['handle'], taken: handleTaken },
  { collection: 'identities', fields: ['provider', 'subject'], taken: identityTaken },
  { collection: 'ties', fields: ['user_id', 'other_id'], taken: changedMeanwhile },
  { collection: 'conversations', fields: ['user_id', 'other_id'], taken: changedMeanwhile },
  { collection: 'matches', fields: ['user_id', 'other_id'], taken: changedMeanwhile },
]

export function assertUnique(changes: readonly Change[], rowsOf: (collection: EntityName) => Iterable<object>) {
  for (const { collection, fields, taken } of uniqueRules) {
    const own = changes.filter((change) => change.collection === collection)
    if (!own.some(({ type }) => type === 'save')) continue
    const rows = new Map([...(rowsOf(collection) as Iterable<Row>)].map((row) => [row.id, row]))
    const saved = new Map<unknown, Row>()
    for (const change of own) {
      if (change.type === 'save') saved.set(change.entity.id, change.entity as unknown as Row)
      else {
        saved.delete(change.key)
        rows.delete(change.key)
      }
    }
    for (const [id, entity] of saved) rows.set(id, entity)
    for (const [id, entity] of saved) {
      for (const [otherId, row] of rows) {
        if (otherId !== id && fields.every((field) => row[field] === entity[field])) throw taken()
      }
    }
  }
}
