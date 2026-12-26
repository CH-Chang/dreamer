import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { startAuthentication, startRegistration } = vi.hoisted(() => ({
  startAuthentication: vi.fn(),
  startRegistration: vi.fn(),
}))
vi.mock('@simplewebauthn/browser', () => ({ startAuthentication, startRegistration }))

const failure = (name: string) => Object.assign(new Error('failed'), { name })
const load = () => import('../passkeys')

describe('passkeys', () => {
  beforeEach(() => vi.resetModules())
  afterEach(() => vi.unstubAllGlobals())

  it('is offered only by a browser that knows passkeys', async () => {
    expect(await (await load()).passkeysAvailable()).toBe(false)
    vi.resetModules()
    vi.stubGlobal('PublicKeyCredential', class {})
    expect(await (await load()).passkeysAvailable()).toBe(true)
  })

  it('answers quietly when the person closes the prompt', async () => {
    const { getPasskey, createPasskey } = await load()
    startAuthentication.mockRejectedValueOnce(failure('NotAllowedError'))
    expect(await getPasskey({ challenge: 'c' })).toBeNull()
    startRegistration.mockRejectedValueOnce(failure('AbortError'))
    expect(await createPasskey({} as never)).toBeNull()
  })

  it('says when the device already has a passkey', async () => {
    const { createPasskey } = await load()
    startRegistration.mockRejectedValueOnce(failure('InvalidStateError'))
    await expect(createPasskey({} as never)).rejects.toThrow('已經有這個帳號的通行密鑰')
  })
})

describe('passkeys in the app', () => {
  const Passkeys = { isAvailable: vi.fn(), create: vi.fn(), get: vi.fn() }

  beforeEach(() => {
    vi.resetModules()
    vi.doMock('../native', () => ({ isNative: true }))
    vi.doMock('../native/passkeys-plugin', () => ({ Passkeys }))
  })
  afterEach(() => {
    vi.doUnmock('../native')
    vi.doUnmock('../native/passkeys-plugin')
  })

  it('uses the plugin and hides passkeys when it fails', async () => {
    Passkeys.isAvailable.mockRejectedValueOnce(new Error('unimplemented'))
    const { passkeysAvailable, createPasskey, getPasskey } = await load()
    expect(await passkeysAvailable()).toBe(false)
    Passkeys.get.mockResolvedValueOnce({ passkey: { id: 'p' } })
    expect(await getPasskey({ challenge: 'c' })).toEqual({ id: 'p' })
    Passkeys.get.mockRejectedValueOnce(Object.assign(new Error(), { code: 'CANCELLED' }))
    expect(await getPasskey({ challenge: 'c' })).toBeNull()
    Passkeys.get.mockRejectedValueOnce(Object.assign(new Error(), { code: 'NOT_FOUND' }))
    await expect(getPasskey({ challenge: 'c' })).rejects.toThrow('找不到夢貘的通行密鑰')
    const code = 'androidx.credentials.TYPE_CREATE_PUBLIC_KEY_CREDENTIAL_DOM_EXCEPTION/androidx.credentials.TYPE_INVALID_STATE_ERROR'
    Passkeys.create.mockRejectedValueOnce(Object.assign(new Error(), { code }))
    await expect(createPasskey({} as never)).rejects.toThrow('已經有這個帳號的通行密鑰')
  })
})
