import { useState } from 'react'
import { describe, it, expect } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CustomSelect } from '../CustomSelect'
import { Dialog } from '../motion'

const options = [
  { value: 'apple', label: 'Apple' },
  { value: 'banana', label: 'Banana' },
  { value: 'cherry', label: 'Cherry' },
]

function Harness() {
  const [value, setValue] = useState('apple')
  return (
    <>
      <label htmlFor="fruit">水果</label>
      <CustomSelect id="fruit" value={value} onChange={setValue} options={options} />
    </>
  )
}

const activeOption = (select: HTMLElement) =>
  document.getElementById(select.getAttribute('aria-activedescendant')!)

describe('CustomSelect keyboard', () => {
  it('is reachable by its label and picks with arrows and Enter', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const select = screen.getByRole('combobox', { name: '水果' })
    select.focus()
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(activeOption(select)).toHaveTextContent('Banana')
    await user.keyboard('{Enter}')
    expect(select).toHaveTextContent('Banana')
    expect(select).toHaveFocus()
  })

  it('supports Home, End and typeahead', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    const select = screen.getByRole('combobox')
    select.focus()
    await user.keyboard('{End}')
    expect(activeOption(select)).toHaveTextContent('Cherry')
    await user.keyboard('{Home}')
    expect(activeOption(select)).toHaveTextContent('Apple')
    await user.keyboard('ba')
    expect(activeOption(select)).toHaveTextContent('Banana')
  })

  it('closes on Escape without closing the surrounding dialog', async () => {
    const user = userEvent.setup()
    render(<Dialog open onClose={() => { throw new Error('dialog closed') }} title="設定"><Harness /></Dialog>)
    await user.click(screen.getByRole('combobox'))
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('listbox')).not.toBeInTheDocument())
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
