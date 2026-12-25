import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gateway } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import DreamPage from '../DreamPage'

vi.mock('../../../app/google-access', () => ({ prepareGoogle: async () => {} }))
const polishText = vi.hoisted(() => vi.fn())
vi.mock('../text-ai', () => ({ polishText, suggestTitles: vi.fn() }))

const ownerControls = ['編輯', '刪除', '生成', '編輯紀錄']

describe('dream page', () => {
  let app: ReturnType<typeof createLocalApp>

  beforeEach(async () => {
    app = createLocalApp()
    await app.register('bob')
    await app.signIn('ann')
  })

  it('gives its owner the controls', async () => {
    const { id } = await app.dream('ann', { title: '鯨的歌' })
    renderAt('/', <DreamPage id={id} />)
    expect(await screen.findByRole('heading', { name: '鯨的歌', level: 1 })).toBeInTheDocument()
    for (const name of ownerControls) expect(screen.getByRole('button', { name })).toBeInTheDocument()
  })

  it('gives others no controls', async () => {
    const { id } = await app.dream('bob', { title: '鯨的歌' })
    renderAt('/', <DreamPage id={id} />)
    expect(await screen.findByRole('heading', { name: '鯨的歌', level: 1 })).toBeInTheDocument()
    for (const name of ownerControls) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /bob/ })).toHaveAttribute('href', '/@bob')
  })

  it('leaves out the card when a visitor has no picture to see', async () => {
    const { id } = await app.dream('bob', { title: '鯨的歌' })
    renderAt('/', <DreamPage id={id} />)
    await screen.findByRole('heading', { name: '鯨的歌', level: 1 })
    expect(screen.queryByRole('heading', { name: '作品' })).not.toBeInTheDocument()
  })

  it('tells a missing or private dream from a failure', async () => {
    const { id } = await app.dream('bob', { visibility: 'private' })
    renderAt('/', <DreamPage id={id} />)
    expect(await screen.findByRole('heading', { name: '找不到這個夢境' })).toBeInTheDocument()
  })

  it('offers sharing only for public dreams', async () => {
    const { id } = await app.dream('ann', { visibility: 'private' })
    renderAt('/', <DreamPage id={id} />)
    await screen.findByRole('button', { name: '編輯' })
    expect(screen.queryByRole('button', { name: '複製連結' })).not.toBeInTheDocument()
  })

  it('saves only what was edited and lists it in the history', async () => {
    const { id } = await app.dream('ann', { title: '舊標題' })
    renderAt('/', <DreamPage id={id} />)
    await userEvent.click(await screen.findByRole('button', { name: '編輯' }))
    const title = screen.getByRole('textbox', { name: '標題' })
    await userEvent.clear(title)
    await userEvent.type(title, '新標題')
    await userEvent.click(screen.getByRole('button', { name: '儲存' }))
    expect(await screen.findByRole('heading', { name: '新標題' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '編輯紀錄' }))
    expect(await screen.findByRole('list', { name: '編輯紀錄' })).toHaveTextContent('從「舊標題」改為「新標題」')
    expect((await gateway().dreams.history(id)).map(({ changes }) => Object.keys(changes))).toEqual([['title']])
  })

  it('changes who sees the dream afterwards', async () => {
    const { id } = await app.dream('ann')
    renderAt('/', <DreamPage id={id} />)
    await userEvent.click(await screen.findByRole('button', { name: '編輯' }))
    await userEvent.click(screen.getByRole('radio', { name: '私人' }))
    await userEvent.click(screen.getByRole('radio', { name: '午睡' }))
    await userEvent.click(screen.getByRole('button', { name: '儲存' }))
    expect(await screen.findByText(/午睡 · 私人/)).toBeInTheDocument()
    expect(await gateway().dreams.get(id)).toMatchObject({ visibility: 'private', kind: 'nap' })
  })

  it('asks before edits are lost', async () => {
    const { id } = await app.dream('ann', { title: '舊標題' })
    renderAt('/', <DreamPage id={id} />)
    await userEvent.click(await screen.findByRole('button', { name: '編輯' }))
    await userEvent.type(screen.getByRole('textbox', { name: '標題' }), '二')
    await userEvent.click(screen.getByRole('button', { name: '取消' }))
    const dialog = await screen.findByRole('alertdialog', { name: '還沒儲存' })
    await userEvent.click(within(dialog).getByRole('button', { name: '繼續編輯' }))
    expect(screen.getByRole('textbox', { name: '標題' })).toHaveValue('舊標題二')
    await userEvent.click(screen.getByRole('button', { name: '取消' }))
    await userEvent.click(await screen.findByRole('button', { name: '放棄修改' }))
    expect(await screen.findByRole('heading', { name: '舊標題' })).toBeInTheDocument()
  })

  it('keeps text written while the polishing was under way', async () => {
    let finish!: (text: string) => void
    polishText.mockReturnValue(new Promise((resolve) => (finish = resolve)))
    const { id } = await app.dream('ann', { description: '海' })
    renderAt('/', <DreamPage id={id} />)
    await userEvent.click(await screen.findByRole('button', { name: '編輯' }))
    await userEvent.click(screen.getByRole('button', { name: '潤飾' }))
    const text = screen.getByRole('textbox', { name: '夢境內容' })
    await userEvent.type(text, '很深')
    finish('大海')
    expect(await screen.findByRole('alert')).toHaveTextContent('保留你的版本')
    expect(text).toHaveValue('海很深')
  })

  it('deletes after a confirmation', async () => {
    const { id } = await app.dream('ann')
    renderAt('/', <DreamPage id={id} />)
    await userEvent.click(await screen.findByRole('button', { name: '刪除' }))
    const dialog = screen.getByRole('alertdialog', { name: '刪除夢境' })
    await userEvent.click(within(dialog).getByRole('button', { name: '刪除' }))
    await waitFor(async () => expect(await gateway().dreams.listAll()).toEqual([]))
  })
})
