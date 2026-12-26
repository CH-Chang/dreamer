import { DomainError } from '@dreamer/core'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SecondStepError } from '../../../shared/errors'
import { useConnection } from '../../../stores/connection'
import { useSession } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import { SignInPanel } from '../SignInPanel'

const {
  startServerSession,
  finishSecondStep,
  startPasskeySession,
  fetchPasskeyRequest,
  getPasskey,
  connectDrive,
  signOut,
} = vi.hoisted(() => ({
  startServerSession: vi.fn(),
  finishSecondStep: vi.fn(),
  startPasskeySession: vi.fn(),
  fetchPasskeyRequest: vi.fn(),
  getPasskey: vi.fn(),
  connectDrive: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('../../../app/server-gateway', () => ({
  startServerSession,
  finishSecondStep,
  startPasskeySession,
  fetchPasskeyRequest,
}))
vi.mock('../../../platform/passkeys', () => ({ passkeysAvailable: async () => true, getPasskey }))
vi.mock('../../../app/drive-session', () => ({ connectDrive }))
vi.mock('../../../app/sign-out', () => ({ signOut, changeConnection: vi.fn() }))
vi.mock('../../../app/google-access', () => ({ prepareGoogle: () => Promise.resolve() }))
vi.mock('../sign-in-providers', () => ({
  signInProviders: [
    {
      id: 'google',
      name: 'Google',
      Button: ({ onIdentity }: { onIdentity: (identity: { credential: string }) => void }) => (
        <button onClick={() => onIdentity({ credential: 'ann' })}>登入</button>
      ),
    },
  ],
}))

const refusal = (reason: string) => new DomainError('conflict', '請先確認', reason)
const twoSteps = (...methods: ('totp' | 'passkey' | 'recovery')[]) =>
  new SecondStepError('這個帳號開啟了兩步驟驗證', { ticket: 'ticket', methods })
const consent = () => screen.getByRole('checkbox', { name: '我已滿 18 歲，並同意服務條款與隱私權聲明' })
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }))

describe('consent at sign-in', () => {
  let user: Awaited<ReturnType<ReturnType<typeof createLocalApp>['register']>>

  beforeEach(async () => {
    vi.resetAllMocks()
    const app = createLocalApp()
    user = await app.register('ann')
    app.signOut()
    useConnection.setState({ mode: 'server' })
  })

  it('asks a person without a stored consent once, without choosing an ID again', async () => {
    startServerSession.mockRejectedValueOnce(refusal('needs_consent')).mockResolvedValueOnce(user)
    renderAt('/', <SignInPanel />)
    await press('登入')
    await screen.findByRole('dialog', { name: '使用前請確認' })
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '同意並繼續' })).toBeDisabled()
    await userEvent.click(consent())
    await press('同意並繼續')
    expect(startServerSession).toHaveBeenLastCalledWith({ provider: 'google', credential: 'ann', acceptedTerms: true })
    expect(useSession.getState().user).toEqual(user)
  })

  it('signs out a person who declines', async () => {
    startServerSession.mockRejectedValueOnce(refusal('needs_consent'))
    renderAt('/', <SignInPanel />)
    await press('登入')
    await press('不同意並登出')
    expect(signOut).toHaveBeenCalledOnce()
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(useSession.getState().user).toBeNull()
  })

  it('asks before it opens Google Drive', async () => {
    useConnection.setState({ mode: 'drive' })
    connectDrive.mockRejectedValueOnce(refusal('needs_terms')).mockResolvedValueOnce(undefined)
    renderAt('/', <SignInPanel />)
    await press('連接 Google Drive')
    await screen.findByRole('dialog', { name: '使用前請確認' })
    await userEvent.click(consent())
    await press('同意並繼續')
    expect(connectDrive.mock.calls).toEqual([[{}], [{ acceptedTerms: true }]])
  })
})

describe('second step at sign-in', () => {
  let user: Awaited<ReturnType<ReturnType<typeof createLocalApp>['register']>>
  const step = () => screen.findByRole('dialog', { name: '再確認一次是你' })

  beforeEach(async () => {
    vi.resetAllMocks()
    const app = createLocalApp()
    user = await app.register('ann')
    app.signOut()
    useConnection.setState({ mode: 'server' })
  })

  it('sends a complete code by itself and keeps the dialog after a wrong one', async () => {
    startServerSession.mockRejectedValueOnce(twoSteps('totp', 'recovery'))
    finishSecondStep
      .mockRejectedValueOnce(new DomainError('unauthenticated', '數字不對', 'wrong_code'))
      .mockResolvedValueOnce(user)
    renderAt('/', <SignInPanel />)
    await press('登入')
    await step()
    const field = screen.getByRole('textbox', { name: '驗證器上的六位數字' })
    expect(field).toHaveAttribute('autocomplete', 'one-time-code')
    await userEvent.type(field, '111111')
    expect(await screen.findByRole('alert')).toHaveTextContent('數字不對')
    expect(useSession.getState().user).toBeNull()
    await userEvent.type(field, '123456')
    await waitFor(() => expect(useSession.getState().user).toEqual(user))
    expect(finishSecondStep).toHaveBeenLastCalledWith('ticket', { method: 'totp', code: '123456' })
  })

  it('follows after the consent', async () => {
    startServerSession.mockRejectedValueOnce(refusal('needs_consent')).mockRejectedValueOnce(twoSteps('recovery'))
    finishSecondStep.mockResolvedValueOnce(user)
    renderAt('/', <SignInPanel />)
    await press('登入')
    await userEvent.click(await screen.findByRole('checkbox'))
    await press('同意並繼續')
    await step()
    await userEvent.type(screen.getByRole('textbox', { name: '備用碼' }), 'abcd-efgh-jkmn{Enter}')
    await waitFor(() => expect(useSession.getState().user).toEqual(user))
  })

  it('offers the passkey first and other methods below', async () => {
    startServerSession.mockRejectedValueOnce(twoSteps('totp', 'passkey', 'recovery'))
    fetchPasskeyRequest.mockResolvedValue({ challenge: 'c' })
    getPasskey.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'p' })
    finishSecondStep.mockResolvedValueOnce(user)
    renderAt('/', <SignInPanel />)
    await press('登入')
    await step()
    expect(screen.getByRole('button', { name: '改用備用碼' })).toBeInTheDocument()
    await press('使用通行密鑰')
    expect(finishSecondStep).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await press('使用通行密鑰')
    await waitFor(() => expect(useSession.getState().user).toEqual(user))
    expect(fetchPasskeyRequest).toHaveBeenLastCalledWith('ticket')
  })

  it.each([
    [new DomainError('unauthenticated', '逾時', 'ticket_expired'), '登入已逾時'],
    [new DomainError('quota', '太多次', 'too_many_tries'), '試了太多次'],
  ])('goes back to signing in after %s', async (error, words) => {
    startServerSession.mockRejectedValueOnce(twoSteps('totp'))
    finishSecondStep.mockRejectedValueOnce(error)
    renderAt('/', <SignInPanel />)
    await press('登入')
    await step()
    await userEvent.type(screen.getByRole('textbox'), '123456')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.getByRole('alert')).toHaveTextContent(words)
  })

  it('can be left, which forgets the person', async () => {
    startServerSession.mockRejectedValueOnce(twoSteps('totp'))
    renderAt('/', <SignInPanel />)
    await press('登入')
    await step()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(signOut).toHaveBeenCalledOnce()
  })

  it('signs in with a passkey alone', async () => {
    getPasskey.mockResolvedValueOnce({ id: 'p' })
    startPasskeySession.mockResolvedValueOnce(user)
    renderAt('/', <SignInPanel />)
    await press('使用通行密鑰登入')
    await waitFor(() => expect(useSession.getState().user).toEqual(user))
    expect(startPasskeySession).toHaveBeenCalledWith({ id: 'p' })
  })
})
