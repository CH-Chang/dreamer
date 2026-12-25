import { registerPlugin } from '@capacitor/core'
import { SocialLogin } from '@capgo/capacitor-social-login'
import { NoticeError } from '../../shared/errors'

declare global {
  interface ImportMetaEnv {
    readonly VITE_GOOGLE_CLIENT_ID?: string
    readonly VITE_GOOGLE_IOS_CLIENT_ID?: string
  }
}

interface GoogleAccessPlugin {
  authorize(options: { scopes: string[]; selectAccount: boolean }): Promise<{ token: string; scopes: string[] }>
  clearToken(options: { token: string }): Promise<void>
}

const ACCOUNT_CHOSEN = 'dreamer_google_account_chosen'
const TOKEN_LIFETIME_MS = 50 * 60_000

const GoogleAccess = registerPlugin<GoogleAccessPlugin>('GoogleAccess')

let ready: Promise<void> | undefined

const prepare = () =>
  (ready ??= SocialLogin.initialize({
    google: {
      webClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID,
      iOSClientId: import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID,
      iOSServerClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID,
      skipAuthOnlyAuthorizationAfterSignIn: true,
    },
  }).catch((error) => {
    ready = undefined
    throw error
  }))

async function sha256(text: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

// Google signs only the hash, so a stolen token is useless without the nonce itself.
export async function signInWithGoogle(): Promise<{ credential: string; nonce: string }> {
  const nonce = crypto.randomUUID()
  try {
    await prepare()
    const { result } = await SocialLogin.login({ provider: 'google', options: { nonce: await sha256(nonce) } })
    if (result.responseType !== 'online' || !result.idToken) throw new Error('No ID token')
    return { credential: result.idToken, nonce }
  } catch (error) {
    throw new NoticeError('Google 登入未完成，請再試一次', { cause: error })
  }
}

export async function signOutOfGoogle() {
  localStorage.removeItem(ACCOUNT_CHOSEN)
  await prepare()
  await SocialLogin.logout({ provider: 'google' })
}

export async function authorizeGoogle(scopes: string[]) {
  const granted = await GoogleAccess.authorize({ scopes, selectAccount: !localStorage.getItem(ACCOUNT_CHOSEN) }).catch(
    (error) => {
      throw new NoticeError(
        error.code === 'denied' ? '需要同意 Google 授權才能繼續' : '暫時無法連接 Google，請稍後再試',
        { cause: error },
      )
    },
  )
  if (!scopes.every((scope) => granted.scopes.includes(scope))) throw new NoticeError('需要同意 Google 授權才能繼續')
  localStorage.setItem(ACCOUNT_CHOSEN, 'true')
  return { scopes, token: granted.token, expiresAt: Date.now() + TOKEN_LIFETIME_MS }
}

export const forgetGoogleToken = (token: string) => GoogleAccess.clearToken({ token }).catch(() => undefined)
