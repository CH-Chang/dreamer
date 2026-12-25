import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, it } from 'vitest'
import { ChoiceGroup } from '../ChoiceGroup'

function Harness() {
  const [value, setValue] = useState<'public' | 'private'>('public')
  return (
    <ChoiceGroup
      label="誰看得到"
      value={value}
      onChange={setValue}
      choices={[
        { value: 'public', label: '公開', hint: '所有人都看得到' },
        { value: 'private', label: '私人', hint: '只有你看得到' },
      ]}
    />
  )
}

it('describes the chosen option', async () => {
  render(<Harness />)
  await userEvent.click(screen.getByRole('radio', { name: '私人' }))
  expect(screen.getByRole('radio', { name: '私人' })).toBeChecked()
  expect(screen.getByRole('radio', { name: '私人' })).toHaveAccessibleDescription('只有你看得到')
})
