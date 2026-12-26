import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { Row, Rows } from '../Row'

it('names a row by its label, hint and value', () => {
  render(
    <MemoryRouter>
      <Rows label="帳號">
        <Row icon="edit" label="編輯" onClick={() => {}} />
        <Row label="語言" hint="介面文字" value="中文" to="/settings" />
      </Rows>
    </MemoryRouter>,
  )
  expect(screen.getByRole('list', { name: '帳號' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '編輯' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: '語言 介面文字 中文' })).toHaveAttribute('href', '/settings')
})

it('ignores a second click while busy', async () => {
  const onClick = vi.fn()
  render(<Row label="同步" busy onClick={onClick} />)
  await userEvent.click(screen.getByRole('button', { name: '同步' }))
  expect(onClick).not.toHaveBeenCalled()
})
