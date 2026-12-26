import { remove, save } from '@dreamer/core'
import { describe, expect, it } from 'vitest'
import { createSheetsStore, diaryTitles, prepareSpreadsheet } from '../src/google-sheets'
import { at, artwork, comment, dream, editLog, identity, message, rateLimit, user } from './entities'
import { openSheets } from './stores'

const headers = {
  users: ['email', 'name', 'avatar_url', 'role', 'created_at', 'language', 'ai_mode', 'custom_gcp_project_id', 'custom_gcp_location'],
  dreams: ['id', 'email', 'date', 'description', 'title', 'tags', 'visibility', 'title_candidates', 'created_at', 'updated_at'],
  videos: ['id', 'dream_id', 'email', 'status', 'video_url', 'with_character', 'created_at', 'updated_at', 'mode'],
  categories: ['id', 'name', 'color', 'icon', 'email', 'sort_order', 'created_at'],
  comics: ['id', 'dream_id', 'email', 'status', 'image_url', 'with_character', 'created_at', 'updated_at', 'mode'],
  rate_limits: ['id', 'type', 'scope', 'daily_limit', 'monthly_limit', 'created_at', 'updated_at'],
  comments: ['id', 'dream_id', 'target_type', 'target_id', 'email', 'content', 'parent_id', 'mentions', 'created_at', 'updated_at'],
  edit_logs: ['id', 'dream_id', 'edited_at', 'changes', 'created_at'],
  identities: ['id', 'user_id', 'provider', 'subject', 'email', 'created_at'],
  settings: ['id', 'model', 'options', 'updated_at'],
  ties: ['id', 'user_id', 'other_id', 'follows', 'followed_by', 'blocks', 'blocked_by', 'is_hidden', 'followed_at', 'hidden_at'],
  conversations: ['id', 'thread_id', 'user_id', 'other_id', 'state', 'box', 'is_blocked', 'unread', 'last_message_id', 'last_at', 'read_at', 'read_up_to', 'visible_from'],
  messages: ['id', 'thread_id', 'user_id', 'client_id', 'text', 'url', 'attachment', 'created_at'],
  reports: ['id', 'user_id', 'reported_id', 'type', 'reason', 'note', 'message', 'comment', 'created_at'],
  match_profiles: ['id', 'gender', 'birth_year', 'region', 'fits', 'regions', 'min_age', 'max_age', 'dreams', 'omens', 'signs', 'starts_on', 'seen_on', 'gender_changed_at', 'joined_at'],
  match_traits: ['id', 'user_id', 'date', 'omens', 'signs', 'updated_at'],
  match_lists: ['id', 'day', 'items'],
  matches: ['id', 'code', 'seed', 'user_id', 'other_id', 'state', 'likeness', 'omens', 'dream_id', 'other_dream_id', 'blocks', 'has_written', 'exchanges', 'wants_reveal', 'other_wants_reveal', 'unread', 'last_message_id', 'last_at', 'read_at', 'read_up_to'],
  securities: ['id', 'two_step', 'totp_secret', 'recovery_codes', 'updated_at'],
  passkeys: ['id', 'user_id', 'public_key', 'counter', 'transports', 'name', 'backed_up', 'created_at', 'used_at'],
}

const dreamRow = (id: string, title = id) => [id, 'a@x.com', '2026-08-10', 'text', title, '[]', 'public', '[]', at, at]

const openOwner = (rows: Partial<Record<keyof typeof headers, string[][]>> = {}, columnCount = 26) =>
  openSheets(
    Object.fromEntries(Object.entries(headers).map(([title, header]) => [title, [header, ...(rows[title as keyof typeof headers] ?? [])]])),
    columnCount,
  )

describe('reading existing sheets', () => {
  it('reads and changes messages from before photos seen once', async () => {
    const { open } = openOwner({ messages: [['n1', 't1', 'u2', 'n1', '你好', '', '', at]] })
    const store = open()
    expect(await store.messages.get('n1')).toEqual(message('n1'))
    const photo = message('n2', { url: 'drive://1', once: true })
    await store.commit([save('messages', message('n1', { text: '改' })), save('messages', photo)])
    expect(await open().messages.find()).toEqual([message('n1', { text: '改' }), photo])
  })

  it('skips blank rows and keeps the last row of a duplicated key', async () => {
    const { open } = openOwner({ dreams: [dreamRow('d1'), [], Array(10).fill(''), dreamRow('d2', 'old'), dreamRow('d2', 'new')] })
    expect((await open().dreams.find()).map(({ title }) => title)).toEqual(['d1', 'new'])
  })

  it('converts old dates, limits, statuses and defaults', async () => {
    const old = dreamRow('d1')
    old[2] = '2026/8/9'
    old[6] = ''
    old[5] = 'broken'
    const { open } = openOwner({
      dreams: [old],
      users: [['a@x.com', 'A']],
      videos: [['v1', 'd1', 'a@x.com', 'pending', '', 'TRUE', at]],
      comics: [['p1', 'd1', 'a@x.com', 'done', 'drive://1', 'FALSE', at, at, 'custom']],
      rate_limits: [['r1', 'comic', 'system', '0', 'abc', at]],
      edit_logs: [['l1', 'd1', at, '{}']],
    })
    const store = open()
    expect(await store.dreams.get('d1')).toMatchObject({ date: '2026-08-09', visibility: 'public', tags: [] })
    expect(await store.users.get('a@x.com')).toEqual(user('a@x.com', { handle: '', avatar_url: '', created_at: '' }))
    expect(await store.artworks.get('v1')).toEqual(artwork('v1', { with_character: true, updated_at: '' }))
    expect(await store.artworks.get('p1')).toMatchObject({ kind: 'comic', url: 'drive://1', mode: 'custom' })
    expect(await store.rateLimits.get('r1')).toMatchObject({ daily_limit: 0, monthly_limit: 60 })
    expect(await store.editLogs.get('l1')).toEqual(editLog('l1', { changes: {} }))
  })

  it('reads double-encoded mentions and leaves the cell alone', async () => {
    const mentions = JSON.stringify(JSON.stringify(['b@x.com']))
    const { open, rowsOf } = openOwner({ comments: [['c1', 'd1', 'dream', 'd1', 'a@x.com', 'hi', '', mentions, at, at]] })
    const store = open()
    const found = await store.comments.get('c1')
    expect(found).toEqual(comment('c1', { mentions: ['b@x.com'] }))
    await store.commit([save('comments', { ...found!, content: 'new' })])
    expect(rowsOf('comments')[1]).toEqual(['c1', 'd1', 'dream', 'd1', 'a@x.com', 'new', '', mentions, at, at])
  })

  it('refuses a sheet without its key column', async () => {
    const { open, rowsOf, state } = openOwner()
    rowsOf('dreams')[0] = dreamRow('d1')
    await expect(open().dreams.find()).rejects.toThrow('no "id" column')
    await expect(open().commit([save('dreams', dream('d2'))])).rejects.toThrow('no "id" column')
    expect(state.updates).toEqual([])
  })
})

describe('accounts in existing sheets', () => {
  const old = { users: [['a@x.com', 'A', '', 'admin', at]], dreams: [dreamRow('d1')] }

  it('links old rows to their user and offers a pending Google identity', async () => {
    const { open, state } = openOwner(old)
    const store = open()
    expect(await store.dreams.find({ where: { user_id: 'a@x.com' } })).toMatchObject([{ id: 'd1', kind: 'night' }])
    expect(await store.identities.find()).toEqual([
      identity('google:a@x.com', { user_id: 'a@x.com', subject: 'pending:a@x.com' }),
    ])
    expect(state.updates.some(({ appendCells }) => appendCells)).toBe(false)
  })

  it('keeps the user and the bound identity when the email changes', async () => {
    const { open, rowsOf } = openOwner(old)
    const store = open()
    const found = await store.users.get('a@x.com')
    const [pending] = await store.identities.find()
    await store.commit([
      save('users', { ...found!, email: 'new@x.com', handle: 'moon' }),
      save('identities', { ...pending, subject: '1', email: 'new@x.com' }),
    ])
    expect(rowsOf('users')[0].slice(0, 9)).toEqual(headers.users)
    const reopened = open()
    expect(await reopened.users.find()).toEqual([{ ...found, email: 'new@x.com', handle: 'moon' }])
    expect(await reopened.identities.find()).toMatchObject([{ user_id: 'a@x.com', subject: '1' }])
  })

  it('leaves no email behind in a cleared comment', async () => {
    const { open, rowsOf } = openOwner({ comments: [['c1', 'd1', 'dream', 'd1', 'a@x.com', 'hi', '', '[]', at, at]] })
    const store = open()
    await store.commit([save('comments', { ...(await store.comments.get('c1'))!, user_id: '', content: '' })])
    expect(JSON.stringify(rowsOf('comments'))).not.toContain('a@x.com')
    expect(await open().comments.get('c1')).toMatchObject({ user_id: '', content: '' })
  })
})

describe('writing existing sheets', () => {
  it('changes only edited cells of the right row and keeps newer sheet values', async () => {
    const { open, rowsOf } = openOwner({ dreams: [dreamRow('d1'), [], dreamRow('d2', 'old'), dreamRow('d2'), dreamRow('d3')] })
    const store = open()
    const found = await store.dreams.get('d2')
    rowsOf('dreams').splice(1, 0, dreamRow('d0'))
    rowsOf('dreams')[5][3] = 'edited in the sheet'
    await store.commit([save('dreams', { ...found!, title: '007' })])
    const expected = dreamRow('d2', '007')
    expected[3] = 'edited in the sheet'
    expect(rowsOf('dreams').slice(1)).toEqual([dreamRow('d0'), dreamRow('d1'), [], dreamRow('d2', 'old'), expected, dreamRow('d3')])
  })

  it('clears every row of a removed key without moving others', async () => {
    const { open, rowsOf } = openOwner({ dreams: [dreamRow('d1'), dreamRow('d2'), dreamRow('d1'), dreamRow('d3')] })
    const store = open()
    await store.commit([remove('dreams', 'd1')])
    expect(rowsOf('dreams').map(([id]) => id)).toEqual(['id', '', 'd2', '', 'd3'])
    expect(await open().dreams.get('d1')).toBeNull()
  })

  it('matches columns by name and adds missing ones after everything else', async () => {
    const { open, rowsOf } = openOwner({}, 7)
    rowsOf('users').splice(0, 1, ['name', 'email', 'avatar_url', 'role', 'created_at', 'language'], ['A', 'a@x.com', '', 'admin', at, 'en-US', 'note'])
    const store = open()
    const found = await store.users.get('a@x.com')
    await store.commit([save('users', { ...found!, ai_mode: 'custom', custom_gcp_project_id: 'my-project' })])
    expect(rowsOf('users')).toEqual([
      ['name', 'email', 'avatar_url', 'role', 'created_at', 'language', '', 'ai_mode', 'custom_gcp_project_id', 'id'],
      ['A', 'a@x.com', '', 'admin', at, 'en-US', 'note', 'custom', 'my-project', 'a@x.com'],
    ])
    expect(await open().users.get('a@x.com')).toMatchObject({ role: 'admin', ai_mode: 'custom' })
  })

  it('adds the operation column only when it is needed', async () => {
    const { open, rowsOf } = openOwner()
    const store = open()
    await store.commit([save('artworks', artwork('v1'))])
    expect(rowsOf('videos')[0]).toEqual(headers.videos)
    await store.commit([save('artworks', artwork('v1', { operation: 'operations/1' }))])
    expect(rowsOf('videos')[0]).toEqual([...headers.videos, 'operation'])
    expect(rowsOf('comics')).toHaveLength(1)
    expect(await open().artworks.get('v1')).toEqual(artwork('v1', { operation: 'operations/1' }))
  })

  it('writes the header first when a sheet is empty', async () => {
    const { open, rowsOf } = openOwner()
    rowsOf('rate_limits').length = 0
    await open().commit([save('rateLimits', rateLimit('r1'))])
    expect(rowsOf('rate_limits')).toEqual([headers.rate_limits, ['r1', 'video', 'system', '0', '30', at]])
  })

  it('stores formulas as plain text', async () => {
    const { open, state } = openOwner()
    await open().commit([save('dreams', dream('d1', { description: '=1+1' }))])
    expect(JSON.stringify(state.updates)).toContain('{"stringValue":"=1+1"}')
  })

  it('rejects a cell over the limit', async () => {
    const { open, state } = openOwner()
    const tooLong = dream('d1', { description: 'x'.repeat(50_001) })
    await expect(open().commit([save('dreams', tooLong)])).rejects.toMatchObject({ code: 'invalid' })
    expect(state.updates).toEqual([])
  })
})

describe('concurrency and failures', () => {
  it('keeps concurrent writes from one store and from separate stores', async () => {
    const { open, rowsOf } = openOwner({ dreams: [dreamRow('d1')] })
    const store = open()
    await store.dreams.find()
    await Promise.all([
      store.commit([save('dreams', dream('d2'))]),
      store.commit([save('dreams', dream('d2', { title: 'T' }))]),
      open().commit([save('dreams', dream('d3'))]),
    ])
    expect(rowsOf('dreams').map(([id]) => id).sort()).toEqual(['d1', 'd2', 'd3', 'id'])
    expect((await store.dreams.get('d2'))?.title).toBe('T')
  })

  it('writes back a value that was changed and restored', async () => {
    const { open } = openOwner({ dreams: [dreamRow('d1')] })
    const store = open()
    const found = await store.dreams.get('d1')
    await store.commit([save('dreams', { ...found!, title: 'T' })])
    await store.commit([save('dreams', found!)])
    expect((await open().dreams.get('d1'))?.title).toBe('d1')
  })

  it('does not show or keep part of a failed commit', async () => {
    const { open, state, rowsOf } = openOwner({ dreams: [dreamRow('d1')] })
    const store = open()
    const found = await store.dreams.get('d1')
    const changes = [save('dreams', { ...found!, title: 'T' }), save('editLogs', editLog('l1'))]
    state.failWrites = true
    await expect(store.commit(changes)).rejects.toMatchObject({ status: 503 })
    expect(await store.dreams.get('d1')).toEqual(found)
    expect(rowsOf('edit_logs')).toHaveLength(1)
    state.failWrites = false
    await store.commit(changes)
    expect((await open().dreams.get('d1'))?.title).toBe('T')
  })

  it('uses few requests', async () => {
    const { open, state } = openOwner({ dreams: [dreamRow('d1')] })
    const store = open()
    await Promise.all([store.users.find(), store.dreams.find(), store.artworks.find()])
    expect(state.requests).toBe(1)
    await store.commit([remove('dreams', 'd1'), save('artworks', artwork('v1')), save('comments', comment('c1'))])
    expect(state.requests).toBe(4)
    await store.dreams.find()
    await store.commit([remove('comments', 'c1')])
    expect(state.requests).toBe(6)
  })

  it('creates missing sheets once', async () => {
    const { open, rowsOf, state } = openSheets({ Notes: [['mine']] })
    const store = open()
    await store.commit([save('dreams', dream('d1'))])
    expect(rowsOf('Notes')).toEqual([['mine']])
    expect(await store.dreams.find()).toEqual([dream('d1')])
    expect(state.updates.filter(({ addSheet }) => addSheet)).toHaveLength(20)
  })

  it('leaves the sheets for other people out of a diary', async () => {
    const { request, state } = openSheets()
    await prepareSpreadsheet(request, 'sheet', diaryTitles)
    const store = createSheetsStore(request, 'sheet', 0, diaryTitles)
    await store.commit([save('dreams', dream('d1'))])
    expect(await store.dreams.count()).toBe(1)
    expect([await store.ties.find(), await store.messages.count()]).toEqual([[], 0])
    expect(state.updates.filter(({ addSheet }) => addSheet)).toHaveLength(10)
  })
})
