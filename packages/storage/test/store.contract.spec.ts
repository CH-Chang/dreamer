import { remove, save, stored, swap, type Change, type Dream, type Repository, type Store } from '@dreamer/core'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  at,
  artwork,
  category,
  comment,
  conversation,
  dream,
  editLog,
  identity,
  match,
  matchDetails,
  matchList,
  matchTraits,
  message,
  passkey,
  rateLimit,
  report,
  security,
  setting,
  tie,
  user,
} from './entities'
import { storeFactories } from './stores'

const ids = (rows: { id: string }[]) => rows.map(({ id }) => id)

const samples: Change[] = [
  save('users', user('u1', { role: 'admin', ai_mode: 'custom', custom_gcp_project_id: 'my-project', bio: '夢', default_visibility: 'private', consented_at: at })),
  save('identities', identity('i1')),
  save('dreams', dream('d1', { visibility: 'private', kind: 'nap', description: '=1+1\n"q", \'s\' 🌙' })),
  save('dreams', dream('007', { title: '', tags: [], title_candidates: [] })),
  save('categories', category('c1', { sort_order: 12 })),
  save('artworks', artwork('v1', { with_character: true, operation: 'operations/1', model: 'm1', options: { sound: 'on' } })),
  save('artworks', artwork('p1', { kind: 'comic', status: 'done', url: 'drive://1', mode: 'custom' })),
  save('comments', comment('m1', { mentions: ['u2'] })),
  save('comments', comment('m2', { parent_id: 'm1', target_type: 'comic', target_id: 'p1' })),
  save('editLogs', editLog('l1')),
  save('rateLimits', rateLimit('r1')),
  save('settings', setting('comic')),
  save('settings', setting('text', { options: {} })),
  save('ties', tie('t1', { blocked_by: true, is_hidden: true })),
  save('conversations', conversation('w1')),
  save('messages', message('n1')),
  save('messages', message('n2', { text: '', url: 'drive://3', attachment: { kind: 'audio', name: '錄音', size: 9, seconds: 1.5 } })),
  save('messages', message('n3', { url: 'drive://4', attachment: { kind: 'image', name: '', size: 9 }, once: true, opened_at: at, opened_by: 'hash' })),
  save('reports', report('o1')),
  save('reports', report('o3', { type: 'comment', comment: { text: '你好', dreamId: 'd1' } })),
  save('reports', report('o2', { type: 'message', message: { text: '你好', attachment: null } })),
  save('matchProfiles', matchDetails('u1')),
  save('matchTraits', matchTraits('d1')),
  save('matchLists', matchList('u1')),
  save('matches', match('m1')),
  save('securities', security('u1')),
  save('passkeys', passkey('k1')),
]

describe.each(storeFactories)('%s store', (_, create) => {
  let store: Store
  const saveDreams = (...dreams: Dream[]) => store.commit(dreams.map((entity) => save('dreams', entity)))

  beforeEach(async () => {
    store = await create()
  })

  it('round-trips every collection in one commit', async () => {
    await store.commit(samples)
    for (const change of samples) {
      if (change.type !== 'save') continue
      expect(await store[change.collection].get(change.entity.id)).toEqual(change.entity)
    }
    expect(await store.dreams.get('missing')).toBeNull()
  })

  it('updates and removes by key', async () => {
    await store.commit(samples)
    await store.commit([
      save('users', user('u1', { name: 'B', ai_mode: 'system' })),
      save('artworks', artwork('v1', { status: 'done', url: 'drive://2' })),
      remove('artworks', 'p1'),
      remove('dreams', 'missing'),
    ])
    expect(await store.users.find()).toEqual([user('u1', { name: 'B', ai_mode: 'system' })])
    expect(await store.artworks.find()).toEqual([artwork('v1', { status: 'done', url: 'drive://2' })])
    await store.commit([remove('users', 'u1'), remove('identities', 'i1')])
    expect(await store.users.get('u1')).toBeNull()
  })

  it('finds rows by several ranges and by lists that share a value', async () => {
    await store.commit([
      save('matchProfiles', matchDetails('u1', { birth_year: 1990, max_age: 40, regions: ['taipei', 'yilan'] })),
      save('matchProfiles', matchDetails('u2', { birth_year: 2000 })),
      save('matchProfiles', matchDetails('u3', { birth_year: 2005, min_age: 30, fits: [] })),
    ])
    const find = async (query: Parameters<Store['matchProfiles']['find']>[0]) => ids(await store.matchProfiles.find(query)).sort()
    expect(await find({ range: [{ field: 'birth_year', from: 1990, to: 2000 }, { field: 'max_age', from: 50 }] })).toEqual(['u2'])
    expect(await find({ range: [{ field: 'max_age', from: 9 }, { field: 'min_age', to: 20 }] })).toEqual(['u1', 'u2'])
    expect(await find({ range: [] })).toEqual(['u1', 'u2', 'u3'])
    expect(await find({ overlaps: { regions: ['*', 'yilan'] } })).toEqual(['u1', 'u2', 'u3'])
    expect(await find({ overlaps: { regions: ['yilan'] } })).toEqual(['u1'])
    expect(await find({ overlaps: { fits: ['friends/female/*'], regions: ['*'] } })).toEqual(['u2'])
    expect(await find({ overlaps: { fits: [] } })).toEqual([])
  })

  it('allows one match for each pair and side', async () => {
    await store.commit([save('matches', match('m1')), save('matches', match('m2', { user_id: 'u2', other_id: 'u1' }))])
    await expect(store.commit([save('matches', match('m3', { code: 'c2' }))])).rejects.toMatchObject({ reason: 'changed' })
  })

  it('replaces an entity only while it is unchanged', async () => {
    const before = artwork('v1', { status: 'generating', options: { sound: 'on' } })
    await store.commit([save('artworks', before)])
    const after = (status: 'done' | 'failed') => ({ ...before, status })
    const replaced = await Promise.all([
      store.replace([swap('artworks', before, after('done'))]),
      store.replace([swap('artworks', before, after('failed'))]),
    ])
    expect(replaced).toEqual([true, false])
    expect(await store.artworks.get('v1')).toEqual(after('done'))
    expect(await store.replace([swap('artworks', artwork('missing'), artwork('missing'))])).toBe(false)
    expect(await store.artworks.count()).toBe(1)
  })

  it('lets a photo be opened by one of two at once', async () => {
    const side = conversation('w1')
    const photo = message('n1', { url: 'drive://1', once: true })
    await store.commit([save('conversations', side), save('messages', photo), save('messages', message('n2'))])
    const open = (opened_at: string) =>
      store.replace([swap('conversations', side, side), swap('messages', photo, { ...photo, opened_at })])
    expect(await Promise.all([open('1'), open('2')])).toEqual([true, false])
    expect(await store.messages.get('n1')).toEqual({ ...photo, opened_at: '1' })
    const range = { field: 'url', from: ' ' } as const
    expect(ids(await store.messages.find({ where: { user_id: 'u2', once: true }, range }))).toEqual(['n1'])
  })

  it('replaces several entities and adds others together, or changes nothing', async () => {
    const work = artwork('v1', { status: 'done' })
    const night = dream('d1')
    await store.commit([save('artworks', work), save('dreams', night)])
    const lose = (log: string, before = night) =>
      store.replace(
        [
          swap('artworks', work, { ...work, status: 'lost' }),
          swap('dreams', before, { ...before, visibility: 'private' }),
        ],
        [save('editLogs', editLog(log))],
      )
    expect(await lose('l0', { ...night, title: '改過的標題' })).toBe(false)
    expect([await store.artworks.get('v1'), await store.dreams.get('d1')]).toEqual([work, night])
    expect(await store.editLogs.count()).toBe(0)

    expect(await Promise.all([lose('l1'), lose('l2')])).toEqual([true, false])
    expect(await store.artworks.get('v1')).toEqual({ ...work, status: 'lost' })
    expect(await store.dreams.get('d1')).toEqual({ ...night, visibility: 'private' })
    expect(ids(await store.editLogs.find())).toEqual(['l1'])
  })

  it('removes together with a replacement, or not at all', async () => {
    const side = conversation('w1')
    await store.commit([save('conversations', side), save('messages', message('n1')), save('messages', message('n2'))])
    const withdraw = (before: typeof side) =>
      store.replace(
        [swap('conversations', before, { ...before, unread: 1 })],
        [save('messages', message('n3')), remove('messages', 'n1')],
      )
    expect(await withdraw({ ...side, unread: 9 })).toBe(false)
    expect(ids(await store.messages.find())).toEqual(['n1', 'n2'])
    expect(await withdraw(side)).toBe(true)
    expect(ids(await store.messages.find()).sort()).toEqual(['n2', 'n3'])
    expect((await store.conversations.get('w1'))?.unread).toBe(1)
  })

  it('commits only while everything expected is unchanged', async () => {
    const sides = Array.from({ length: 150 }, (_, index) => conversation(`w${index}`, { other_id: `o${index}` }))
    const texts = [message('n1'), message('n2', { attachment: { kind: 'image', name: "月'.jpg", size: 1, width: 4, height: 3 } })]
    await store.commit([...sides.map((side) => save('conversations', side)), ...texts.map((text) => save('messages', text))])
    const leave = (last: (typeof sides)[number]) =>
      store.commit(
        [remove('messages', 'n1'), ...sides.map(({ id }) => remove('conversations', id))],
        [...stored('conversations', [...sides.slice(0, -1), last]), ...stored('messages', texts)],
      )
    const last = sides.at(-1)!
    await expect(leave({ ...last, unread: 9 })).rejects.toMatchObject({ code: 'conflict', reason: 'changed' })
    await expect(leave({ ...last, id: 'missing' })).rejects.toMatchObject({ reason: 'changed' })
    expect([await store.conversations.count(), await store.messages.count()]).toEqual([150, 2])
    await leave(last)
    expect([await store.conversations.count(), await store.messages.count()]).toEqual([0, 1])
  })

  it('creates the row of a pair only once', async () => {
    const results = await Promise.allSettled(['a', 'b'].map((id) => store.commit([save('ties', tie(id))])))
    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected'])
    await store.commit([save('users', user('u1')), save('conversations', conversation('w1'))])
    const again = store.replace(
      [swap('users', user('u1'), user('u1', { name: 'B' }))],
      [save('conversations', conversation('w2'))],
    )
    await expect(again).rejects.toMatchObject({ code: 'conflict', reason: 'changed' })
    expect((await store.users.get('u1'))?.name).toBe('A')
  })

  it('leaves out rows by value and compares numbers', async () => {
    await saveDreams(dream('a', { user_id: 'u1' }), dream('b', { user_id: 'u2' }), dream('c', { user_id: 'u3' }))
    const without = (...values: string[]) => ({ without: { field: 'user_id', values } }) as const
    expect(ids(await store.dreams.find(without('u1', 'u3')))).toEqual(['b'])
    expect(await store.dreams.count(without())).toBe(3)
    await store.commit([0, 1, 12].map((unread) => save('conversations', conversation(`w${unread}`, { unread, other_id: `u${unread}` }))))
    const filter = { where: { user_id: 'u1' }, range: { field: 'unread', from: '1' } } as const
    expect(await store.conversations.countBy('box', filter)).toEqual(new Map([['open', 2]]))
  })

  it('applies the last of several changes to one key', async () => {
    await store.commit([save('dreams', dream('d1')), save('dreams', dream('d1', { title: 'T' })), save('dreams', dream('d2')), remove('dreams', 'd2')])
    expect(await store.dreams.find()).toEqual([dream('d1', { title: 'T' })])
  })

  it('filters by text, boolean, number and null', async () => {
    await store.commit([...samples, save('categories', category('c2', { sort_order: 3 }))])
    expect(ids(await store.artworks.find({ where: { with_character: true } }))).toEqual(['v1'])
    expect(ids(await store.artworks.find({ where: { user_id: 'a@x.com', kind: 'comic' } }))).toEqual(['p1'])
    expect(ids(await store.categories.find({ where: { sort_order: 3 } }))).toEqual(['c2'])
    expect(ids(await store.comments.find({ where: { parent_id: null } }))).toEqual(['m1'])
    expect(await store.comments.find({ where: { parent_id: [null, 'm1'] } })).toHaveLength(2)
  })

  it('matches lists of any size and nothing for an empty list', async () => {
    await store.commit(samples)
    const many = ['d1', ...Array.from({ length: 500 }, (_, index) => `missing${index}`)]
    expect(ids(await store.dreams.find({ where: { id: many } }))).toEqual(['d1'])
    expect(await store.dreams.find({ where: { id: [] } })).toEqual([])
    expect(await store.artworks.find({ where: { with_character: [true, false] } })).toHaveLength(2)
  })

  it('combines inclusive ranges, order and limit', async () => {
    await saveDreams(
      dream('a', { date: '2026-08-01' }),
      dream('b', { date: '2026-08-31' }),
      dream('c', { date: '2026-09-01' }),
      dream('d', { date: '2026-08-15', user_id: 'b@x.com' }),
    )
    const query = { where: { user_id: 'a@x.com' }, orderBy: { field: 'date', direction: 'desc' } } as const
    const range = { field: 'date', from: '2026-08-01', to: '2026-08-31' } as const
    expect(ids(await store.dreams.find({ ...query, range }))).toEqual(['b', 'a'])
    expect(ids(await store.dreams.find({ ...query, limit: 1 }))).toEqual(['c'])
    expect(ids(await store.dreams.find({ ...query, range: { field: 'date', from: '2026-08-31' } }))).toEqual(['c', 'b'])
  })

  it('keeps handles and identities unique, also between parallel commits', async () => {
    const people = ['u1', 'u2'].map((id) => save('users', user(id)))
    const results = await Promise.allSettled(people.map((person) => store.commit([person])))
    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected'])
    expect(await store.users.count()).toBe(1)

    await store.commit([remove('users', 'u1'), remove('users', 'u2'), save('users', user('u1')), save('identities', identity('i1'))])
    await expect(store.commit([save('dreams', dream('d1')), save('users', user('u2'))])).rejects.toMatchObject({
      code: 'conflict',
      reason: 'handle_taken',
    })
    const other = save('users', user('u2', { handle: 'sun' }))
    await expect(store.commit([other, save('identities', identity('i2'))])).rejects.toMatchObject({ reason: 'identity_taken' })
    expect([await store.dreams.count(), await store.users.count(), await store.identities.count()]).toEqual([0, 1, 1])
    await store.commit([save('users', user('u1', { name: 'B' })), other, save('identities', identity('i2', { provider: 'facebook' }))])
    expect(await store.users.count()).toBe(2)
  })

  it('counts what a filter matches', async () => {
    await saveDreams(
      dream('a', { date: '2026-08-01', visibility: 'public' }),
      dream('b', { date: '2026-08-31', visibility: 'public' }),
      dream('c', { visibility: 'private' }),
      dream('d', { user_id: 'b@x.com', visibility: 'public' }),
    )
    const where = { user_id: 'a@x.com', visibility: 'public' } as const
    expect(await store.dreams.count()).toBe(4)
    expect(await store.dreams.count({ where })).toBe(2)
    expect((await store.dreams.keys({ where })).sort()).toEqual(['a', 'b'])
    expect(await store.dreams.keys({ where: { id: [] } })).toEqual([])
    expect(await store.dreams.count({ where, range: { field: 'date', from: '2026-08-02' } })).toBe(1)
    expect(await store.dreams.count({ where: { id: [] } })).toBe(0)
  })

  it('counts rows per value and per list element', async () => {
    await saveDreams(
      dream('a', { tags: ['c1', "it's"] }),
      dream('b', { tags: ['c1'] }),
      dream('c', { tags: [] }),
      dream('d', { tags: ['c2'], visibility: 'private' }),
    )
    const where = { user_id: 'a@x.com', visibility: 'public' } as const
    expect(await store.dreams.countBy('tags', { where })).toEqual(new Map([['c1', 2], ["it's", 1]]))
    expect(await store.dreams.countBy('visibility')).toEqual(new Map([['public', 3], ['private', 1]]))
    expect(await store.dreams.countBy('tags', { where: { id: [] } })).toEqual(new Map())
    await store.commit([
      save('comments', comment('m1')),
      save('comments', comment('m2')),
      save('comments', comment('m3', { dream_id: 'd2' })),
      save('comments', comment('m4', { user_id: '' })),
    ])
    const filter = { where: { dream_id: ['d1', 'd3'] }, range: { field: 'user_id', from: ' ' } } as const
    expect(await store.comments.countBy('dream_id', filter)).toEqual(new Map([['d1', 2]]))
  })

  it('orders numbers by value', async () => {
    await store.commit([9, 10, 1].map((sort_order) => save('categories', category(`c${sort_order}`, { sort_order }))))
    const found = await store.categories.find({ orderBy: { field: 'sort_order', direction: 'asc' } })
    expect(ids(found)).toEqual(['c1', 'c9', 'c10'])
  })

  it.each(['asc', 'desc'] as const)('pages %s through equal values without gaps', async (direction) => {
    const days = ['01', '02', '03', '03', '03', '04']
    await saveDreams(...days.map((day, index) => dream(`d${index}`, { created_at: `2026-08-${day}T00:00:00.000Z` })))
    for (const limit of [1, 2, 4]) {
      const seen: string[] = []
      let after: { value: string; key: string } | undefined
      for (;;) {
        const page = await store.dreams.find({ orderBy: { field: 'created_at', direction }, after, limit })
        if (!page.length) break
        seen.push(...ids(page))
        after = { value: page.at(-1)!.created_at, key: page.at(-1)!.id }
      }
      const expected = days.map((_, index) => `d${index}`)
      expect(seen).toEqual(direction === 'asc' ? expected : expected.reverse())
    }
  })

  it('does not share objects with callers', async () => {
    await saveDreams(dream('d1'))
    const found = await (store.dreams as Repository<Dream>).get('d1')
    found!.tags.push('changed')
    expect(await store.dreams.get('d1')).toEqual(dream('d1'))
  })
})
