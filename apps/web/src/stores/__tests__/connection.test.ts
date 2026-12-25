import { renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const openPage = async (isStandalone: boolean) => {
  vi.resetModules()
  vi.doMock('../../platform/runtime', () => ({ isStandalone }))
  return import('../connection')
}

describe('connection', () => {
  beforeEach(() => localStorage.clear())

  it('asks a standalone page first and remembers the choice', async () => {
    const { useConnection } = await openPage(true)
    expect(useConnection.getState().mode).toBeNull()
    useConnection.getState().connectServer('https://dreams.example.com')
    useConnection.setState({ driveProblem: 'access' })

    const reopened = await openPage(true)
    expect(reopened.useConnection.getState()).toMatchObject({
      mode: 'server',
      serverUrl: 'https://dreams.example.com',
      driveProblem: null,
    })
    reopened.useConnection.getState().disconnect()
    expect((await openPage(true)).useConnection.getState()).toMatchObject({
      mode: null,
      serverUrl: 'https://dreams.example.com',
    })
  })

  it('leaves the site of a server without a choice', async () => {
    ;(await openPage(true)).useConnection.getState().connectDrive()
    const { useConnection } = await openPage(false)
    expect(useConnection.getState()).toMatchObject({ mode: 'server', serverUrl: '' })
  })

  it('takes every shared feature away with Google Drive', async () => {
    const { useCapabilities, useConnection } = await openPage(true)
    useConnection.getState().connectServer('https://dreams.example.com')
    expect(Object.values(readHook(useCapabilities))).not.toContain(false)
    useConnection.getState().connectDrive()
    expect(Object.values(readHook(useCapabilities))).not.toContain(true)
  })
})

const readHook = <T>(hook: () => T) => renderHook(hook).result.current
