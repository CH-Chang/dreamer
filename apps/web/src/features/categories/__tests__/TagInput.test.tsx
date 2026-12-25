import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { gateway } from '../../../stores/session'
import { createLocalApp } from '../../../test/local-app'
import { TagInput } from '../TagInput'

describe('TagInput', () => {
  let sea: string
  let fly: string

  beforeEach(async () => {
    await createLocalApp().signIn('ann')
    sea = (await gateway().categories.create({ name: '海洋' })).id
    fly = (await gateway().categories.create({ name: '飛行' })).id
  })

  it.each(['#', '＃'])('finds tags typed after %s', async (prefix) => {
    const onChange = vi.fn()
    render(<TagInput selected={[]} onChange={onChange} />)
    const input = screen.getByRole('combobox')
    await userEvent.type(input, `${prefix}海`)
    await screen.findByRole('option', { name: '海洋' })
    await userEvent.type(input, '{Enter}')
    expect(onChange).toHaveBeenCalledWith([sea])
  })

  it('ignores Enter while an input method is composing', async () => {
    const onChange = vi.fn()
    render(<TagInput selected={[]} onChange={onChange} />)
    const input = screen.getByRole('combobox')
    await userEvent.type(input, '海')
    await screen.findByRole('option', { name: '海洋' })
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })
    expect(onChange).not.toHaveBeenCalled()
  })

  it('removes a tag by its named button or Backspace', async () => {
    const onChange = vi.fn()
    render(<TagInput selected={[sea, fly]} onChange={onChange} />)
    await userEvent.click(await screen.findByRole('button', { name: '移除標籤 海洋' }))
    expect(onChange).toHaveBeenLastCalledWith([fly])
    await userEvent.type(screen.getByRole('combobox'), '{Backspace}')
    expect(onChange).toHaveBeenLastCalledWith([sea])
  })
})
