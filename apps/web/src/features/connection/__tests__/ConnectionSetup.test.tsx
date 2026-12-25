import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NoticeError } from '../../../shared/errors'
import { useConnection } from '../../../stores/connection'
import { renderAt } from '../../../test/local-app'
import ConnectionSetup from '../ConnectionSetup'

const findServer = vi.hoisted(() => vi.fn())
vi.mock('../server-address', () => ({ findServer }))

describe('connection setup', () => {
  beforeEach(() => {
    findServer.mockReset()
    useConnection.setState({ mode: null, serverUrl: 'https://suggested.example.com' })
    renderAt('/', <ConnectionSetup />)
  })

  it('tests the address before it connects', async () => {
    findServer.mockRejectedValueOnce(new NoticeError('這個網址不是夢貘伺服器'))
    const address = screen.getByRole('textbox', { name: '伺服器網址' })
    expect(address).toHaveValue('https://suggested.example.com')
    await userEvent.clear(address)
    await userEvent.type(address, 'dreams.example.com')
    await userEvent.click(screen.getByRole('button', { name: '測試並繼續' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('這個網址不是夢貘伺服器')
    expect(useConnection.getState().mode).toBeNull()

    findServer.mockResolvedValue('https://dreams.example.com')
    await userEvent.click(screen.getByRole('button', { name: '測試並繼續' }))
    expect(useConnection.getState()).toMatchObject({ mode: 'server', serverUrl: 'https://dreams.example.com' })
  })

  it('needs no address for Google Drive', async () => {
    await userEvent.click(screen.getByRole('radio', { name: /Google Drive/ }))
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '繼續' }))
    expect(useConnection.getState().mode).toBe('drive')
    expect(findServer).not.toHaveBeenCalled()
  })
})
