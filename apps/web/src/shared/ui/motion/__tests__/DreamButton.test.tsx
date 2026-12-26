import { createRef } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DreamButton, IconButton } from '../DreamButton'

describe('DreamButton', () => {
  it('keeps native submit behaviour and forwards the ref', async () => {
    const onSubmit = vi.fn((event) => event.preventDefault())
    const ref = createRef<HTMLButtonElement>()
    render(<form onSubmit={onSubmit}><DreamButton ref={ref}>送出</DreamButton></form>)
    await userEvent.click(screen.getByRole('button', { name: '送出' }))
    expect(onSubmit).toHaveBeenCalledOnce()
    expect(ref.current).toBeInstanceOf(HTMLButtonElement)
  })

  it('blocks clicks and submits while loading but stays focusable', async () => {
    const onSubmit = vi.fn((event) => event.preventDefault())
    const onClick = vi.fn()
    render(<form onSubmit={onSubmit}><DreamButton loading onClick={onClick}>儲存</DreamButton></form>)
    const button = screen.getByRole('button')
    await userEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
    expect(onSubmit).not.toHaveBeenCalled()
    expect(button).toHaveAttribute('aria-busy', 'true')
    expect(button).toHaveFocus()
  })

  it('shines after a form has succeeded, not after an error', async () => {
    const form = (loading: boolean, error?: string) => (
      <form>
        {error && <p role="alert">{error}</p>}
        <DreamButton loading={loading}>儲存</DreamButton>
      </form>
    )
    const { rerender } = render(form(true))
    rerender(form(false, '沒有網路'))
    await Promise.resolve()
    expect(screen.getByRole('button')).not.toHaveAttribute('data-done')
    rerender(form(true))
    rerender(form(false))
    await Promise.resolve()
    expect(screen.getByRole('button')).toHaveAttribute('data-done')
  })

  it('names icon buttons from the label', () => {
    render(<IconButton label="關閉"><svg /></IconButton>)
    expect(screen.getByRole('button', { name: '關閉' })).toHaveAttribute('type', 'button')
  })
})
