import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createLocalApp, renderAt } from '../../../test/local-app'
import { RegistrationDialog } from '../RegistrationDialog'

describe('registration', () => {
  const onAccept = vi.fn()

  beforeEach(async () => {
    onAccept.mockReset()
    const app = createLocalApp()
    await app.register('ann')
    app.signOut()
    renderAt('/', <RegistrationDialog open busy={false} error={null} onAccept={onAccept} onCancel={() => {}} />)
  })

  const submit = () => screen.getByRole('button', { name: '同意條款並完成註冊' })

  it('needs consent and a free handle', async () => {
    await screen.findByText('這個 ID 可以使用')
    expect(submit()).toBeDisabled()
    const consent = screen.getByRole('checkbox', { name: '我已滿 18 歲，並同意服務條款與隱私權聲明' })
    for (const [name, path] of [['服務條款', '/terms'], ['隱私權聲明', '/privacy']]) {
      const link = screen.getByRole('link', { name })
      expect(link).toHaveAttribute('href', expect.stringMatching(new RegExp(`${path}$`)))
      expect(link).toHaveAttribute('target', '_blank')
    }
    await userEvent.click(consent)
    expect(submit()).toBeEnabled()
    const handle = screen.getByRole('textbox', { name: '公開 ID' })
    await userEvent.clear(handle)
    await userEvent.type(handle, 'ann')
    expect(await screen.findByText('這個 ID 已有人使用')).toBeInTheDocument()
    expect(submit()).toBeDisabled()
    await userEvent.type(handle, 'ika')
    await waitFor(() => expect(submit()).toBeEnabled())
    await userEvent.click(submit())
    expect(onAccept).toHaveBeenCalledWith(expect.objectContaining({ handle: 'annika' }))
  })
})
