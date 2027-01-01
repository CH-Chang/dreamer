import { OMENS } from '@dreamer/core'
import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { createLocalApp, renderAt } from '../../../test/local-app'
import DreamPage from '../../dreams/DreamPage'
import { catalog, partnerThings, type Keepsake } from '../catalog'
import { keepsakeFor } from '../keepsake'
import { chooseKeepsakes } from '../keepsake-setting'

const dreamOf = (description: string, id = 'a') => ({ id, title: '', description })
const ids = Array.from({ length: 400 }, (_, index) => `dream-${index}`)
const row = { name: '這個夢留下了一件東西' }

describe('keepsake', () => {
  it('fits an omen of the dream and stays the same', () => {
    const thing = keepsakeFor(dreamOf('我在森林裡'))
    expect(thing?.omen).toBe('forest')
    expect(keepsakeFor(dreamOf('我在森林裡'))).toBe(thing)
    expect(keepsakeFor(dreamOf('什麼都沒有'))).toBeNull()
  })

  it('stays away from dreams that may hurt', () => {
    for (const text of ['奶奶過世後帶我去看海', '在海邊被追', '我在海裡快溺水了', '貓咬我', '月亮下的醫院', 'the ocean, and blood']) {
      expect(keepsakeFor(dreamOf(text)), text).toBeNull()
    }
  })

  it('treats the thing of a partner like any other, and leaves the other dreams alone', () => {
    const own = catalog.filter(({ omen }) => omen === 'sea')
    const sold: Keepsake = { ...own[0], id: 'sold', partner: { name: '書店', href: 'https://example.com/' } }
    const before = ids.map((id) => keepsakeFor(dreamOf('海', id), own)!)
    const after = ids.map((id) => keepsakeFor(dreamOf('海', id), [...own, sold])!)
    const won = after.filter(({ id }) => id === 'sold').length / ids.length
    expect(won).toBeGreaterThan(0.23)
    expect(won).toBeLessThan(0.43)
    after.forEach((thing, index) => thing.id === 'sold' || expect(thing).toBe(before[index]))
  })

  it('has a name for everything once, and sends nothing along to a shop', () => {
    const things = [...catalog, ...partnerThings]
    expect(new Set(things.map(({ id }) => id)).size).toBe(things.length)
    for (const { omen, partner } of things) {
      expect(OMENS[omen]).toBeDefined()
      if (partner) expect(partner.href).toMatch(/^https:/)
    }
  })
})

describe('keepsake on the page of a dream', () => {
  let app: ReturnType<typeof createLocalApp>

  beforeEach(async () => {
    chooseKeepsakes('on')
    app = createLocalApp()
    await app.register('bob')
    await app.signIn('ann')
  })

  it('waits behind a row until the owner opens it, and can be turned off', async () => {
    const { id } = await app.dream('ann', { description: '我在森林裡' })
    renderAt('/', <DreamPage id={id} />)
    await userEvent.click(await screen.findByRole('button', row))
    expect(screen.getByRole('dialog', row)).toHaveTextContent('因為夢見了森林')
    expect(screen.queryByText(/合作/)).not.toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    act(() => chooseKeepsakes('off'))
    expect(screen.queryByRole('button', row)).not.toBeInTheDocument()
  })

  it('is not shown to others', async () => {
    const { id } = await app.dream('bob', { title: '林', description: '我在森林裡' })
    renderAt('/', <DreamPage id={id} />)
    await screen.findByRole('heading', { name: '林', level: 1 })
    expect(screen.queryByRole('button', row)).not.toBeInTheDocument()
  })
})
