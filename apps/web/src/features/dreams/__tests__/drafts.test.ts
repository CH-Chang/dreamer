import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useDrafts } from '../../../stores/drafts'
import { gateway, useSession } from '../../../stores/session'
import { createLocalApp } from '../../../test/local-app'
import { useDreamDraft } from '../use-dream-draft'

const suggestTitlesQuietly = vi.hoisted(() => vi.fn())
vi.mock('../text-ai', () => ({ suggestTitlesQuietly }))

describe('dream drafts', () => {
  let app: ReturnType<typeof createLocalApp>

  beforeEach(async () => {
    useDrafts.setState({ drafts: {}, progress: {} })
    suggestTitlesQuietly.mockReset().mockResolvedValue(['鯨的歌'])
    app = createLocalApp()
    await app.signIn('ann')
  })

  it('keeps one draft per date and account', async () => {
    const { result, rerender } = renderHook(({ date }) => useDreamDraft(date), {
      initialProps: { date: '2026-12-01' },
    })
    act(() => result.current.change({ description: '夜裡' }))
    rerender({ date: '2026-12-02' })
    expect(result.current.description).toBe('')
    act(() => result.current.change({ description: '午睡' }))
    rerender({ date: '2026-12-01' })
    expect(result.current.description).toBe('夜裡')
    await act(async () => void (await app.signIn('bob')))
    expect(result.current.description).toBe('')
  })

  it('saves several dreams on one day', async () => {
    const { result } = renderHook(() => useDreamDraft('2026-12-01'))
    for (const text of ['夜裡', '午睡']) {
      act(() => result.current.change({ description: text }))
      await act(async () => void (await result.current.save()))
    }
    const dreams = await gateway().dreams.listMonth(2026, 12)
    expect(dreams.map(({ description, title }) => [description, title])).toEqual([
      ['夜裡', '鯨的歌'],
      ['午睡', '鯨的歌'],
    ])
    expect(result.current.description).toBe('')
  })

  it('presets who sees the dream and saves every choice', async () => {
    await gateway().users.update({ default_visibility: 'private' })
    act(() => useSession.getState().patchUser({ default_visibility: 'private' }))
    const { result } = renderHook(() => useDreamDraft('2026-12-01'))
    expect(result.current.visibility).toBe('private')
    act(() => result.current.change({ description: '海', visibility: 'public', kind: 'nap' }))
    await act(async () => void (await result.current.save()))
    expect(await gateway().dreams.listAll()).toMatchObject([{ visibility: 'public', kind: 'nap' }])
    expect(result.current).toMatchObject({ visibility: 'private', kind: 'night' })
  })

  it('saves once when asked twice', async () => {
    const { result } = renderHook(() => useDreamDraft('2026-12-01'))
    act(() => result.current.change({ description: '夜裡' }))
    await act(async () => void (await Promise.all([result.current.save(), result.current.save()])))
    expect(await gateway().dreams.listAll()).toHaveLength(1)
  })

  it('keeps the text when saving fails', async () => {
    vi.spyOn(app.store, 'commit').mockRejectedValueOnce(new Error('down'))
    const { result } = renderHook(() => useDreamDraft('2026-12-01'))
    act(() => result.current.change({ description: '夜裡' }))
    await act(async () => void (await result.current.save()))
    expect(result.current).toMatchObject({ description: '夜裡', saving: false, error: '發生錯誤，請稍後再試' })
  })

  it('saves nothing for an account that has left', async () => {
    let finishNaming!: (titles: string[]) => void
    suggestTitlesQuietly.mockReturnValue(new Promise((resolve) => (finishNaming = resolve)))
    const { result } = renderHook(() => useDreamDraft('2026-12-01'))
    act(() => result.current.change({ description: '夜裡' }))
    act(() => void result.current.save())
    await act(async () => void (await app.signIn('bob')))
    await act(async () => finishNaming([]))
    await waitFor(async () => expect(await gateway().dreams.listAll()).toEqual([]))
    expect(await app.as('ann').dreams.listAll()).toEqual([])
  })
})
