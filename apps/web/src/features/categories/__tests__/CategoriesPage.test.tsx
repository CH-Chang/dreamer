import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { gateway } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import CategoriesPage from '../CategoriesPage'

it('counts the dreams of a category, renames it and deletes it', async () => {
  const app = createLocalApp()
  await app.signIn('ann')
  const { id } = await gateway().categories.create({ name: '飛行' })
  await app.dream('ann', { tags: [id] })
  renderAt('/categories', <CategoriesPage />)

  const row = (await screen.findByText('飛行')).closest('li')!
  await waitFor(() => expect(row).toHaveTextContent('1 個夢'))

  await userEvent.click(within(row).getByRole('button', { name: '編輯' }))
  const name = screen.getByRole('textbox', { name: '新的名稱' })
  await userEvent.clear(name)
  await userEvent.type(name, '墜落')
  await userEvent.click(within(row).getByRole('button', { name: '湖青色' }))
  await userEvent.click(within(row).getByRole('button', { name: '星辰' }))
  await userEvent.click(screen.getByRole('button', { name: '儲存' }))
  await screen.findByText('墜落')
  expect(await gateway().categories.list()).toMatchObject([{ name: '墜落', color: '#7cc4c0', icon: 'star' }])

  await userEvent.click(screen.getByRole('button', { name: '刪除' }))
  await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: '刪除' }))
  expect(await screen.findByText('還沒有類別')).toBeInTheDocument()
})
