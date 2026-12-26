import { DomainError } from '../domain/errors'
import type { Filter, Query, Repository } from '../ports/store'

export interface Page<T> {
  items: T[]
  nextCursor: string | null
}

type OrderField<T> = NonNullable<Query<T>['orderBy']>['field']

function parseCursor(cursor: string) {
  const [value, key] = cursor.split('|')
  if (!value || !key) throw new DomainError('invalid', '分頁位置不正確')
  return { value, key }
}

export async function findPage<T extends { id: string }>(
  repository: Repository<T>,
  filter: Filter<T>,
  field: OrderField<T>,
  size: number,
  cursor?: string | null,
): Promise<Page<T>> {
  const rows = await repository.find({
    ...filter,
    orderBy: { field, direction: 'desc' },
    after: cursor ? parseCursor(cursor) : undefined,
    limit: size + 1,
  })
  const items = rows.slice(0, size)
  const last = items.at(-1)
  return { items, nextCursor: last && rows.length > size ? `${last[field]}|${last.id}` : null }
}
