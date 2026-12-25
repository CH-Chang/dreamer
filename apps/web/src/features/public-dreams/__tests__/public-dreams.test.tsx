import { act, renderHook, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gateway } from '../../../stores/session'
import { createLocalApp } from '../../../test/local-app'
import { updatePublicDream, type MediaKind } from '../public-dreams'
import { usePublicDreams } from '../use-public-dreams'

const read = (author = '', kind?: MediaKind) =>
  renderHook(() => usePublicDreams({ author, kind }), { wrapper: MemoryRouter }).result

describe('public dreams', () => {
  let app: ReturnType<typeof createLocalApp>

  beforeEach(async () => {
    app = createLocalApp()
    await app.register('bob')
    await app.signIn('ann')
  })

  it('pages to the end, newest first and without private dreams', async () => {
    for (let index = 0; index < 12; index++) await app.dream('ann', { title: `${index}` })
    await app.dream('ann', { title: '秘密', visibility: 'private' })
    const list = read()
    await waitFor(() => expect(list.current.items).toHaveLength(10))
    act(() => {
      list.current.loadMore()
      list.current.loadMore()
    })
    await waitFor(() => expect(list.current.ended).toBe(true))
    expect(list.current.items.map(({ title }) => title)).toEqual([...Array(12).keys()].reverse().map(String))
  })

  it('keeps loading until a dream of the chosen kind shows', async () => {
    const drawn = await app.dream('ann', { title: '有漫畫' })
    const { id } = await gateway().artworks.begin({
      dreamId: drawn.id,
      kind: 'comic',
      mode: 'system',
      withCharacter: false,
    })
    await gateway().artworks.finish(id, 'drive://picture')
    for (let index = 0; index < 11; index++) await app.dream('ann')
    const list = read('', 'comic')
    await waitFor(() => expect(list.current.items.map(({ title }) => title)).toEqual(['有漫畫']))
  })

  it('shows one author only', async () => {
    await app.dream('ann')
    await app.dream('bob', { title: '鮑伯的夢' })
    const list = read('bob')
    await waitFor(() => expect(list.current.items.map(({ title }) => title)).toEqual(['鮑伯的夢']))
  })

  it('stops on an error until asked again', async () => {
    await app.dream('ann')
    const find = vi.spyOn(app.store.dreams, 'find').mockRejectedValueOnce(new Error('down'))
    const list = read()
    await waitFor(() => expect(list.current.error).toBeTruthy())
    expect(find).toHaveBeenCalledTimes(1)
    act(() => list.current.loadMore())
    await waitFor(() => expect(list.current.items).toHaveLength(1))
  })

  it('drops a dream as soon as it turns private', async () => {
    const dream = await app.dream('ann')
    const list = read()
    await waitFor(() => expect(list.current.items).toHaveLength(1))
    act(() => updatePublicDream({ ...dream, visibility: 'private' }))
    expect(list.current.items).toEqual([])
  })
})
