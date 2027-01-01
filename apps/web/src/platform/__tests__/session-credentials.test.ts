import type { User } from '@dreamer/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeIndexedDb } from '../../test/fake-indexed-db'

const ann = { id: 'ann' } as User
const issued = { signingKey: btoa('k'.repeat(32)) }

const openTab = async () => {
  vi.resetModules()
  return (await import('../session-credentials')).sessionCredentials
}

describe('session credentials', () => {
  let storage: ReturnType<typeof createFakeIndexedDb>

  beforeEach(() => {
    storage = createFakeIndexedDb()
    vi.stubGlobal('indexedDB', storage.indexedDB)
  })

  afterEach(() => vi.unstubAllGlobals())

  it('opens the storage again after a failure', async () => {
    await (await openTab()).save(ann, issued)
    const restored = await openTab()
    storage.failNextOpen()
    expect(await restored.read()).toMatchObject({ userId: 'ann' })
  })

  it('tells an unreadable key from a missing one', async () => {
    const tab = await openTab()
    storage.failNextOpen()
    storage.failNextOpen()
    expect(await tab.read()).toBeUndefined()
    expect(await tab.read()).toBeNull()
  })

  it.each([
    ['is closed without notice', (database: Record<string, any>) => database.close()],
    ['is closed by the browser', (database: Record<string, any>) => (database.close(), database.onclose())],
    ['makes way for another version', (database: Record<string, any>) => database.onversionchange()],
  ])('reads on when the connection %s', async (_, interrupt) => {
    const tab = await openTab()
    await tab.save(ann, issued)
    interrupt(storage.databases[0])
    expect(await tab.read()).toMatchObject({ userId: 'ann' })
    expect(storage.databases).toHaveLength(2)
  })

  it('keeps the session of the open page when storage is blocked', async () => {
    vi.stubGlobal('indexedDB', undefined)
    const tab = await openTab()
    await tab.save(ann, issued)
    expect(await tab.read()).toMatchObject({ userId: 'ann' })
    await tab.clear()
    expect(await tab.read()).toBeNull()
  })

  it('notices a sign-out in another tab', async () => {
    const tab = await openTab()
    await tab.save(ann, issued)
    await (await openTab()).clear()
    expect(await tab.read()).toBeNull()
  })
})
