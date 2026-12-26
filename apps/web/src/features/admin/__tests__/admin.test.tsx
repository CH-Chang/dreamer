import { save } from '@dreamer/core'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../../../app/App'
import { gateway, useSession } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'

vi.mock('../../../app/google-access', () => ({ prepareGoogle: () => new Promise(() => {}) }))
vi.mock('../../../app/server-gateway', () => ({
  endServerSession: async () => {},
  restoreServerSession: async () => {},
}))

const heading = (name: string | RegExp) => screen.findByRole('heading', { name, level: 1 })

describe('administration', () => {
  let app: ReturnType<typeof createLocalApp>

  beforeEach(async () => {
    app = createLocalApp()
    await app.register('bob')
    await app.signIn('ann')
  })

  async function promote() {
    await app.store.commit([save('users', { ...useSession.getState().user!, role: 'admin' })])
    useSession.getState().patchUser({ role: 'admin' })
  }

  it('stays hidden from everyone else', async () => {
    const { unmount } = renderAt('/me', <App />)
    await heading('ann')
    expect(screen.queryByRole('link', { name: '管理' })).not.toBeInTheDocument()
    unmount()
    const { router } = renderAt('/admin', <App />)
    await waitFor(() => expect(router.state.location.pathname).toBe('/calendar'))
    expect(screen.queryByRole('heading', { name: '管理' })).not.toBeInTheDocument()
  })

  async function openAdministration() {
    await promote()
    renderAt('/me', <App />)
    await userEvent.click(await screen.findByRole('link', { name: '管理' }))
    await heading('管理')
  }

  const fill = async (label: string, amount: string) => {
    const field = screen.getByRole('textbox', { name: label })
    await userEvent.clear(field)
    await userEvent.type(field, amount)
  }

  it('changes a default', async () => {
    await openAdministration()
    const submit = await screen.findByRole('button', { name: '儲存預設' })
    expect(submit).toBeDisabled()
    await fill('漫畫每日上限', '-7')
    await userEvent.click(submit)
    expect(await screen.findByText('已儲存')).toBeInTheDocument()
    expect(await gateway().artworks.usage('comic')).toMatchObject({ daily_limit: 7 })
  })

  it('shows what the whole site used and changes its caps', async () => {
    const { id: dreamId } = await app.dream('bob')
    const { id } = await app.as('bob').artworks.begin({ dreamId, kind: 'comic', mode: 'system', withCharacter: false })
    await app.claim('bob', id)
    await openAdministration()
    const form = await screen.findByRole('form', { name: '全站上限' })
    const submit = await within(form).findByRole('button', { name: '儲存全站上限' })
    expect(form).toHaveTextContent(/漫畫今天已用 1本月已用 1.*影片今天已用 0本月已用 0.*文字今天已用 0本月已用 0/)
    expect(submit).toBeDisabled()
    await fill('漫畫全站每日上限', '1')
    await userEvent.click(submit)
    expect(await screen.findByText('已儲存')).toBeInTheDocument()
    await expect(
      app.as('bob').artworks.begin({ dreamId, kind: 'comic', mode: 'system', withCharacter: false }),
    ).rejects.toThrow('今天全站的 AI 額度用完了，明天再來')

    await fill('漫畫全站每日上限', '10')
    await fill('漫畫全站每月上限', '1')
    await userEvent.click(submit)
    expect(await screen.findByText('已儲存')).toBeInTheDocument()
    await expect(
      app.as('bob').artworks.begin({ dreamId, kind: 'comic', mode: 'system', withCharacter: false }),
    ).rejects.toThrow('本月全站的 AI 額度用完了，下個月再來')
  })

  it('shows a reported comment with a way to its dream', async () => {
    const { id } = await app.dream('ann')
    const comment = await app.as('bob').comments.create({ target_type: 'dream', target_id: id, content: '討厭的留言' })
    await app.as('ann').social.report({ type: 'comment', target: comment.id, reason: 'harassment', note: '' })
    await openAdministration()
    const report = within(await screen.findByRole('list', { name: '檢舉' })).getByRole('listitem')
    expect(report).toHaveTextContent(/留言，騷擾或霸凌.*@bob.*討厭的留言/)
    expect(within(report).getByRole('link', { name: '前往夢境' })).toHaveAttribute('href', `/dream/${id}`)
  })

  it('resolves a report, and brings it back when that fails', async () => {
    await app.as('ann').social.report({ type: 'user', target: 'bob', reason: 'spam', note: '一直貼廣告' })
    await openAdministration()
    const reports = await screen.findByRole('list', { name: '檢舉' })
    expect(within(reports).getByRole('listitem')).toHaveTextContent(/使用者，垃圾訊息或廣告.*@bob.*@ann.*一直貼廣告/)
    const name = '處理完成 @bob 的檢舉'
    vi.spyOn(app.store, 'commit').mockRejectedValueOnce(new Error('down'))
    await userEvent.click(screen.getByRole('button', { name }))
    expect(await screen.findByText('發生錯誤，請稍後再試')).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('button', { name }))
    expect(await screen.findByText('沒有待處理的檢舉')).toBeInTheDocument()
    await waitFor(async () => expect((await gateway().social.reports()).items).toEqual([]))
  })

  it('changes the models and offers only their options', async () => {
    await openAdministration()
    const video = await screen.findByRole('region', { name: '影片' })
    const submit = screen.getByRole('button', { name: '儲存模型' })
    expect(submit).toBeDisabled()
    await userEvent.click(within(video).getByRole('radio', { name: '9:16' }))
    await userEvent.click(within(video).getByRole('combobox', { name: '影片模型' }))
    await userEvent.click(screen.getByRole('option', { name: /Omni/ }))
    expect(within(video).queryByRole('group', { name: '聲音' })).not.toBeInTheDocument()
    await userEvent.click(within(video).getByRole('radio', { name: '15 秒' }))
    await userEvent.click(submit)
    await waitFor(() => expect(submit).toBeDisabled())
    expect(await screen.findByText('已儲存')).toBeInTheDocument()
    expect((await app.as('bob').models.list()).video).toEqual({
      model: 'gemini-omni-1.2-flash',
      options: { seconds: '15', resolution: '720p', ratio: '9:16' },
    })
  })

  it('adds, edits and removes a personal limit', async () => {
    await openAdministration()
    const add = await screen.findByRole('button', { name: '新增個人上限' })
    await userEvent.click(add)
    const person = screen.getByRole('textbox', { name: '使用者的公開 ID' })
    const submit = () => userEvent.click(screen.getByRole('button', { name: '儲存' }))
    await fill('每日上限', '0')
    await fill('每月上限', '3')
    for (const name of ['nobody', 'system']) {
      await userEvent.clear(person)
      await userEvent.type(person, name)
      await submit()
      expect(await screen.findByText(`找不到 @${name}`)).toBeInTheDocument()
    }
    await userEvent.clear(person)
    await userEvent.type(person, '@Bob')
    await submit()
    const list = await screen.findByRole('list', { name: '個人上限' })
    expect(within(list).getByRole('listitem')).toHaveTextContent(/@bob.*漫畫.*每日 0.*每月 3/)
    expect(await app.as('bob').artworks.usage('comic')).toMatchObject({ daily_limit: 0, monthly_limit: 3 })

    await userEvent.click(screen.getByRole('button', { name: '編輯 @bob 的漫畫上限' }))
    await fill('每日上限', '2')
    await submit()
    await waitFor(() => expect(within(list).getByRole('listitem')).toHaveTextContent('每日 2'))

    await userEvent.click(screen.getByRole('button', { name: '移除 @bob 的漫畫上限' }))
    await userEvent.click(screen.getByRole('button', { name: '確定移除 @bob 的漫畫上限' }))
    expect(await screen.findByText('還沒有個人上限')).toBeInTheDocument()
    await waitFor(() => expect(add).toHaveFocus())
    expect((await app.as('bob').artworks.usage('comic')).daily_limit).not.toBe(2)
  })
})
