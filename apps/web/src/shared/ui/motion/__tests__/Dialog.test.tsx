import { useState } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Dialog } from '../Dialog'

function Harness({ onOuterClose = () => {} }: { onOuterClose?: () => void }) {
  const [outer, setOuter] = useState(false)
  const [inner, setInner] = useState(false)
  return (
    <>
      <button onClick={() => setOuter(true)}>開啟外層</button>
      <Dialog open={outer} onClose={() => { onOuterClose(); setOuter(false) }} title="外層">
        <button onClick={() => setInner(true)}>開啟內層</button>
        <Dialog open={inner} onClose={() => setInner(false)} title="內層">
          <button>內容</button>
        </Dialog>
      </Dialog>
    </>
  )
}

describe('Dialog', () => {
  it('traps focus and wraps in both directions', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByText('開啟外層'))

    const close = screen.getByRole('button', { name: '關閉' })
    const last = screen.getByText('開啟內層')
    await user.tab()
    expect(close).toHaveFocus()
    await user.tab({ shift: true })
    expect(last).toHaveFocus()
    await user.tab()
    expect(close).toHaveFocus()
  })

  it('closes only the top dialog on Escape and returns focus step by step', async () => {
    const user = userEvent.setup()
    const onOuterClose = vi.fn()
    render(<Harness onOuterClose={onOuterClose} />)
    await user.click(screen.getByText('開啟外層'))
    await user.click(screen.getByText('開啟內層'))
    expect(document.documentElement.style.overflow).toBe('hidden')

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '內層' })).not.toBeInTheDocument())
    expect(onOuterClose).not.toHaveBeenCalled()
    expect(screen.getByText('開啟內層')).toHaveFocus()
    expect(document.documentElement.style.overflow).toBe('hidden')

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByText('開啟外層')).toHaveFocus()
    expect(document.documentElement.style.overflow).toBe('')
  })
})
