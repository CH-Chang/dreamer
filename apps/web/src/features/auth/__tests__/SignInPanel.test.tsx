import { DomainError } from '@dreamer/core'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useConnection } from '../../../stores/connection'
import { useSession } from '../../../stores/session'
import { createLocalApp, renderAt } from '../../../test/local-app'
import { SignInPanel } from '../SignInPanel'

const { startServerSession, connectDrive, signOut } = vi.hoisted(() => ({
  startServerSession: vi.fn(),
  connectDrive: vi.fn(),
  signOut: vi.fn(),
}))
vi.mock('../../../app/server-gateway', () => ({ startServerSession }))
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
const consent = () => screen.getByRole('checkbox', { name: '我已滿 18 歲，並同意服務條款與隱私權聲明' })
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }))

describe('consent at sign-in', () => {
  let user: Awaited<ReturnType<ReturnType<typeof createLocalApp>['register']>>

  beforeEach(async () => {
    for (const mock of [startServerSession, connectDrive, signOut]) mock.mockReset()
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
