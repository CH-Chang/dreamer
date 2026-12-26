import { DomainError, type SecurityView } from '@dreamer/core'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RequestError } from '../../../shared/errors'
import { createLocalApp, renderAt } from '../../../test/local-app'
import { AccountSecurity } from '../AccountSecurity'

const { callServer, createPasskey, getPasskey } = vi.hoisted(() => ({
  callServer: vi.fn(),
  createPasskey: vi.fn(),
  getPasskey: vi.fn(),
}))
vi.mock('../../../app/server-gateway', () => ({ callServer }))
vi.mock('../../../platform/passkeys', () => ({ passkeysAvailable: async () => true, createPasskey, getPasskey }))
vi.mock('../../auth/sign-in-providers', () => ({
  signInProviders: [
    {
      id: 'google',
      Button: ({ onIdentity }: { onIdentity: (identity: object) => void }) => (
        <button onClick={() => onIdentity({ credential: 'ann', nonce: 'n' })}>使用 Google 登入</button>
      ),
    },
  ],
}))

const codes = Array.from({ length: 10 }, (_, index) => `abcd-efgh-jkm${index}`)
const passkey = { id: 'p1', name: 'Windows', created_at: '2026-12-26T00:00:00.000Z', used_at: '' }
const press = async (name: string | RegExp) => userEvent.click(await screen.findByRole('button', { name }))

describe('account security', () => {
  let view: SecurityView
  let answers: Record<string, (input: never) => unknown>

  const called = (path: string) => callServer.mock.calls.filter(([name]) => name === `security/${path}`)

  beforeEach(async () => {
    sessionStorage.clear()
    await createLocalApp().signIn('ann')
    view = { twoStep: false, totp: false, recoveryCodesLeft: 0, passkeys: [] }
    answers = {
      'security/read': () => view,
      'security/confirm': () => ({ confirmation: 'sure' }),
      'security/totp/begin': () => ({ secret: 'ABCDEFGH', uri: 'otpauth://totp/x?secret=ABCDEFGH', pending: 'sealed' }),
      'security/totp/finish': () => ({
        security: (view = { ...view, twoStep: true, totp: true, recoveryCodesLeft: 10 }),
        recoveryCodes: codes,
      }),
      'security/passkeys/begin': () => ({ options: {} }),
      'security/passkeys/finish': () => ({ security: { ...view, passkeys: [passkey] }, recoveryCodes: null }),
      'security/two-step': () => ({ security: { ...view, twoStep: false }, recoveryCodes: null }),
      'passkeys/challenge': () => ({ options: { challenge: 'c' } }),
    }
    callServer.mockReset().mockImplementation(async (path: string, input: never) => answers[path](input))
    createPasskey.mockReset()
    getPasskey.mockReset()
  })

  it('switches two steps on and never drops codes that are not saved', async () => {
    renderAt('/', <AccountSecurity />)
    await press('開啟兩步驟驗證')
    await press('使用 Google 登入')
    const setup = await screen.findByRole('dialog', { name: '設定驗證器 App' })
    expect(within(setup).getByRole('img', { name: '驗證器的 QR Code' })).toBeInTheDocument()
    expect(within(setup).getByText('ABCD EFGH')).toBeInTheDocument()

    await userEvent.type(within(setup).getByRole('textbox'), '12 3456')
    const saving = await screen.findByRole('alertdialog', { name: '存好備用碼' })
    expect(called('totp/finish')).toEqual([
      ['security/totp/finish', { pending: 'sealed', code: '123456', confirmation: 'sure' }],
    ])
    expect(within(saving).getAllByRole('listitem').map((item) => item.textContent)).toEqual(codes)

    await userEvent.keyboard('{Escape}')
    expect(within(saving).getByRole('alert')).toHaveTextContent('關閉後就看不到')
    expect(within(saving).getAllByRole('listitem')).toHaveLength(10)
    await userEvent.click(within(saving).getByRole('button', { name: '我已經存好' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(screen.getByText('剩 10 組')).toBeInTheDocument()
  })

  it('keeps the setup open after a wrong code', async () => {
    answers['security/totp/finish'] = () => {
      throw new DomainError('unauthenticated', '數字不對', 'wrong_code')
    }
    renderAt('/', <AccountSecurity />)
    await press(/^驗證器 App/)
    await press('使用 Google 登入')
    const setup = await screen.findByRole('dialog', { name: '設定驗證器 App' })
    const field = within(setup).getByRole('textbox')
    await userEvent.type(field, '111111')
    expect(await within(setup).findByRole('alert')).toHaveTextContent('數字不對')
    expect(field).toHaveValue('')
    expect(field).toHaveFocus()
  })

  it('changes nothing when the confirmation is closed', async () => {
    renderAt('/', <AccountSecurity />)
    await press(/^通行密鑰/)
    await press('新增通行密鑰')
    await screen.findByRole('dialog', { name: '確認是你' })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '確認是你' })).not.toBeInTheDocument())
    expect(called('passkeys/begin')).toEqual([])
    expect(screen.getByRole('button', { name: '新增通行密鑰' })).not.toHaveAttribute('aria-busy')
  })

  it('adds a passkey, and stays quiet when its prompt is closed', async () => {
    renderAt('/', <AccountSecurity />)
    await press(/^通行密鑰/)
    createPasskey.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'p1' })
    await press('新增通行密鑰')
    await press('使用 Google 登入')
    await waitFor(() => expect(createPasskey).toHaveBeenCalledOnce())
    expect(called('passkeys/finish')).toEqual([])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()

    await waitFor(() => expect(screen.queryByRole('dialog', { name: '確認是你' })).not.toBeInTheDocument())
    await press('新增通行密鑰')
    expect(await screen.findByRole('list', { name: '通行密鑰' })).toHaveTextContent('Windows')
    expect(called('confirm')).toHaveLength(1)
  })

  it('asks for a second step, not for Google, while two steps are on', async () => {
    view = { twoStep: true, totp: true, recoveryCodesLeft: 2, passkeys: [] }
    renderAt('/', <AccountSecurity />)
    expect(await screen.findByText(/快用完了/)).toBeInTheDocument()
    await press(/^兩步驟驗證/)
    await press('確定關閉')
    const confirming = await screen.findByRole('dialog', { name: '確認是你' })
    expect(within(confirming).queryByRole('button', { name: '使用 Google 登入' })).not.toBeInTheDocument()
    await userEvent.click(within(confirming).getByRole('button', { name: '改用備用碼' }))
    await userEvent.type(within(confirming).getByRole('textbox', { name: '備用碼' }), 'abcd-efgh-jkmn{Enter}')
    await waitFor(() => expect(called('two-step')).toEqual([['security/two-step', { on: false, confirmation: 'sure' }]]))
    expect(called('confirm')).toEqual([['security/confirm', { method: 'recovery', code: 'abcd-efgh-jkmn' }]])
    expect(await screen.findByRole('button', { name: '開啟兩步驟驗證' })).toBeInTheDocument()
  })

  it('leads to new codes when the answer to switching on is lost', async () => {
    answers['security/totp/finish'] = () => {
      view = { twoStep: true, totp: true, recoveryCodesLeft: 10, passkeys: [] }
      throw new RequestError(0, '無法連線')
    }
    let confirmation = 'google'
    answers['security/confirm'] = ({ method }: { method: string }) => ({ confirmation: (confirmation = method) })
    answers['security/recovery-codes'] = () => {
      if (confirmation === 'google') throw new DomainError('forbidden', '請先確認', 'needs_confirmation')
      return { security: view, recoveryCodes: codes }
    }
    renderAt('/', <AccountSecurity />)
    await press(/^驗證器 App/)
    await press('使用 Google 登入')
    await userEvent.type(await screen.findByRole('textbox'), '123456')
    await screen.findByRole('alertdialog', { name: '備用碼還沒存好' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await press('產生備用碼')
    const confirming = await screen.findByRole('dialog', { name: '確認是你' })
    expect(within(confirming).queryByRole('button', { name: '使用 Google 登入' })).not.toBeInTheDocument()
    await userEvent.type(within(confirming).getByRole('textbox'), '654321')
    const saving = await screen.findByRole('alertdialog', { name: '存好備用碼' })
    await userEvent.click(within(saving).getByRole('button', { name: '我已經存好' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
  })

  it('offers the methods that count once the server refuses Google', async () => {
    renderAt('/', <AccountSecurity />)
    await press(/^通行密鑰/)
    await press('新增通行密鑰')
    const confirming = await screen.findByRole('dialog', { name: '確認是你' })
    answers['security/confirm'] = () => {
      view = { twoStep: true, totp: true, recoveryCodesLeft: 10, passkeys: [] }
      throw new DomainError('forbidden', '請改用其他方式確認', 'method_refused')
    }
    await press('使用 Google 登入')
    expect(await within(confirming).findByRole('textbox', { name: '驗證器上的六位數字' })).toBeInTheDocument()
  })

  it('warns that the last method takes two steps with it', async () => {
    view = { twoStep: true, totp: false, recoveryCodesLeft: 10, passkeys: [passkey] }
    renderAt('/', <AccountSecurity />)
    await press(/^通行密鑰/)
    await press('移除 Windows')
    expect(await screen.findByText(/兩步驟驗證會一起關閉/)).toBeInTheDocument()
  })
})
