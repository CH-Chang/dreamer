import { authorizeGoogle, signInWithGoogle, signOutOfGoogle } from '../google'

const native = vi.hoisted(() => ({
  authorize: vi.fn(),
  initialize: vi.fn(async () => {}),
  login: vi.fn(),
  logout: vi.fn(async () => {}),
}))

vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({ authorize: native.authorize }) }))
vi.mock('@capgo/capacitor-social-login', () => ({ SocialLogin: native }))

const drive = 'https://www.googleapis.com/auth/drive.file'

beforeEach(() => {
  localStorage.clear()
  native.authorize.mockReset().mockResolvedValue({ token: 'token', scopes: [drive] })
})

it('lets Google sign only the hash of the nonce', async () => {
  native.login.mockResolvedValue({ result: { responseType: 'online', idToken: 'id-token' } })
  const { credential, nonce } = await signInWithGoogle()
  expect(credential).toBe('id-token')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce))
  const signed = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  expect(native.login).toHaveBeenCalledWith({ provider: 'google', options: { nonce: signed } })
})

it('explains a cancelled sign-in', async () => {
  native.login.mockRejectedValue(new Error('cancelled'))
  await expect(signInWithGoogle()).rejects.toThrow('Google 登入未完成')
})

it('asks which account to use once, and again after signing out', async () => {
  await authorizeGoogle([drive])
  await authorizeGoogle([drive])
  await signOutOfGoogle()
  await authorizeGoogle([drive])
  expect(native.authorize.mock.calls.map(([{ selectAccount }]) => selectAccount)).toEqual([true, false, true])
})

it('refuses a grant that misses a scope', async () => {
  native.authorize.mockResolvedValue({ token: 'token', scopes: [] })
  await expect(authorizeGoogle([drive])).rejects.toThrow('需要同意 Google 授權')
  expect(localStorage).toHaveLength(0)
})
