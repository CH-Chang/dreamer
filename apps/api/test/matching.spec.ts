import { DatabaseSync } from 'node:sqlite'
import type { MatchChat, MatchDay, MatchProfileInput } from '@dreamer/core'
import { createSqliteDriver, createSqlStore, migrate, type SqlStatement } from '@dreamer/storage/sql'
import { expect, it, vi } from 'vitest'
import { createEmbedder } from '../src/embedder'
import { createHarness, type Session } from './harness'

const details: MatchProfileInput = {
  gender: 'female',
  birthYear: 1991,
  region: 'taipei',
  friends: null,
  romance: [],
  wantedRegions: [],
  minAge: 18,
  maxAge: null,
}

async function withPair() {
  const driver = createSqliteDriver(new DatabaseSync(':memory:'))
  await migrate(driver)
  // D1 takes no more than 100 parameters in one query.
  const check = ({ sql, params }: SqlStatement) => expect(params.length, sql).toBeLessThanOrEqual(100)
  const store = createSqlStore({
    all: (statement) => (check(statement), driver.all(statement)),
    batch: (statements) => (statements.forEach(check), driver.batch(statements)),
  })
  const harness = createHarness({ store })
  const alice = await harness.signIn('alice')
  const bob = await harness.signIn('bob')
  for (const session of [alice, bob]) {
    for (let count = 0; count < 3; count++) await harness.createDream(session)
    await harness.call('matching/join', [details], session)
  }
  return { ...harness, alice, bob }
}

it('matches two people without naming them', async () => {
  const { post, store, alice, bob } = await withPair()
  const answers: string[] = []
  const ask = async <T>(path: string, args: unknown[], session: Session): Promise<T> => {
    const response = await post(path, args, session)
    const answer = await response.text()
    expect(response.status, `${path} ${answer}`).toBe(200)
    if (session === bob) answers.push(answer)
    return JSON.parse(answer) as T
  }
  const { suggestions } = await ask<MatchDay>('matching/today', [], alice)
  const { code } = suggestions[0]
  await ask('matching/invite', [code], alice)
  await ask('matching/today', [], bob)
  await ask('matching/accept', [code], bob)
  for (let count = 0; count < 15; count++) {
    for (const session of [alice, bob]) {
      await ask('matching/send', [{ code, clientId: crypto.randomUUID(), text: '嗨' }], session)
    }
  }
  const chat = await ask<MatchChat>('matching/chat', [code], bob)
  expect(chat).toMatchObject({ stage: 3, dreams: { theirs: { description: '海底的月亮' } } })
  await ask('matching/messages', [code], bob)
  await ask('matching/report', [{ code, messageId: null, reason: 'spam', note: '' }], bob)
  await ask('matching/block', [code], bob)
  await ask('social/blocked', [], bob)
  const dreams = await store.dreams.keys({ where: { user_id: alice.user.id } })
  for (const answer of answers) {
    for (const secret of [alice.user.id, 'alice', ':1991', 'romance', ...dreams]) expect(answer).not.toContain(secret)
  }
})

it('turns the chat into a conversation once both agree', async () => {
  const { call, alice, bob } = await withPair()
  const { suggestions } = await call<MatchDay>('matching/today', [], alice)
  const { code } = suggestions[0]
  await call('matching/invite', [code], alice)
  await call('matching/accept', [code], bob)
  for (let count = 0; count < 30; count++) {
    for (const session of [alice, bob]) {
      await call('matching/send', [{ code, clientId: crypto.randomUUID(), text: '嗨' }], session)
    }
  }
  await call('messages/send', [{ handle: 'bob', clientId: 'c', text: '你好' }], alice)
  await call('matching/setReveal', [code, true], alice)
  expect(await call('matching/setReveal', [code, true], bob)).toMatchObject({ handle: 'alice' })
  expect(await call('messages/conversations', ['open'], alice)).toMatchObject({ items: [{ person: { handle: 'bob' }, state: 'open' }] })
})

it('validates what is sent', async () => {
  const { post, alice } = await withPair()
  for (const fields of [{ gender: 'x' }, { birthYear: '1991' }, { region: 'mars' }, { friends: ['x'] }, { romance: undefined }]) {
    expect((await post('matching/join', [{ ...details, ...fields }], alice)).status, JSON.stringify(fields)).toBe(400)
  }
  expect((await post('matching/setReveal', ['c', 'yes'], alice)).status).toBe(400)
  expect((await post('matching/today', [])).status).toBe(401)
})

it('reads one vector per text from Workers AI', async () => {
  const run = vi.fn(async (): Promise<unknown> => ({ data: [[1], [2]] }))
  const embed = createEmbedder({ run })
  expect(await embed(['a', 'b'])).toEqual([[1], [2]])
  expect(run).toHaveBeenCalledWith('@cf/baai/bge-m3', { text: ['a', 'b'], truncate_inputs: true })
  await expect(embed(['a'])).rejects.toThrow()
  run.mockResolvedValue({})
  await expect(embed(['a'])).rejects.toThrow()
})
