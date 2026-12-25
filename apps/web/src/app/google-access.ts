import { AccessRequiredError, NoticeError } from '../shared/errors'
import { isNative } from '../platform/native'
import { useConnection } from '../stores/connection'
import { useSession } from '../stores/session'
import { useStoragePlace } from '../stores/storage-place'
import { fetchConfig } from './server-gateway'

interface TokenResponse {
  access_token?: string
  expires_in?: number | string
}

interface GoogleAccounts {
  id: {
    initialize(options: { client_id: string; nonce: string; callback: (response: { credential: string }) => void }): void
    renderButton(element: HTMLElement, options: Record<string, unknown>): void
    disableAutoSelect(): void
  }
  oauth2: {
    initTokenClient(options: {
      client_id: string
      scope: string
      login_hint?: string
      callback: (response: TokenResponse) => void
      error_callback: (error: { type: string }) => void
    }): { requestAccessToken(options?: { prompt?: string }): void }
    hasGrantedAllScopes(response: TokenResponse, firstScope: string, ...scopes: string[]): boolean
  }
}

declare global {
  interface Window {
    google?: { accounts: GoogleAccounts }
  }
}

export const driveScope = 'https://www.googleapis.com/auth/drive.file'
export const vertexScope = 'https://www.googleapis.com/auth/cloud-platform'

const EXPIRY_MARGIN_MS = 60_000

let grants: { scopes: string[]; token: string; expiresAt: number }[] = []
let preparing: Promise<{ google: GoogleAccounts | null; clientId: string; mediaReader: string | null }> | undefined

const isDrive = () => useConnection.getState().mode === 'drive'

const readConfig = async () =>
  isDrive() ? { googleClientId: import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '', mediaReader: null } : fetchConfig()

const loadGoogle = async () =>
  window.google?.accounts ??
  new Promise<GoogleAccounts>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    script.onload = () => resolve(window.google!.accounts)
    script.onerror = () => {
      script.remove()
      reject(new NoticeError('無法載入 Google 登入服務，請檢查網路後重試'))
    }
    document.head.append(script)
  })

// Call this before the click that needs a token: browsers only allow the popup right after a click.
export const prepareGoogle = () =>
  (preparing ??= Promise.all([isNative ? null : loadGoogle(), readConfig()])
    .then(([google, { googleClientId, mediaReader }]) => {
      if (google && !googleClientId) throw new NoticeError('這裡尚未設定 Google 登入')
      return { google, clientId: googleClientId, mediaReader }
    })
    .catch((error) => {
      preparing = undefined
      throw error
    }))

export const findToken = (scope: string) =>
  grants.find(({ scopes, expiresAt }) => scopes.includes(scope) && expiresAt > Date.now())?.token

export function requireToken(scope: string): string {
  const token = findToken(scope)
  if (!token) throw new AccessRequiredError()
  return token
}

export async function forgetToken(rejected: string) {
  grants = grants.filter(({ token }) => token !== rejected)
  if (isNative) await (await import('../platform/native/google')).forgetGoogleToken(rejected)
}

export const authorize = (...scopes: string[]) => requestAccess(scopes, '')

export async function requestAccess(scopes: string[], prompt: '' | 'none') {
  const missing = scopes.filter((scope) => !findToken(scope))
  if (!missing.length) return
  if (isNative) {
    const { authorizeGoogle } = await import('../platform/native/google')
    grants.push(await authorizeGoogle(missing))
  } else await requestWebAccess(missing, prompt)
  if (!missing.includes(driveScope)) return
  useConnection.setState({ driveProblem: null })
  useStoragePlace.setState({ isGranted: true })
}

async function requestWebAccess(missing: string[], prompt: '' | 'none') {
  const { google, clientId } = await prepareGoogle()
  await new Promise<void>((resolve, reject) => {
    google!.oauth2
      .initTokenClient({
        client_id: clientId,
        scope: missing.join(' '),
        login_hint: isDrive() ? useSession.getState().user?.email : undefined,
        callback: (response) => {
          const { access_token: token, expires_in } = response
          if (!token || !google!.oauth2.hasGrantedAllScopes(response, missing[0], ...missing.slice(1))) {
            return reject(new NoticeError('需要同意 Google 授權才能繼續'))
          }
          grants.push({
            scopes: missing,
            token,
            expiresAt: Date.now() + Number(expires_in) * 1000 - EXPIRY_MARGIN_MS,
          })
          resolve()
        },
        error_callback: ({ type }) =>
          reject(
            new NoticeError(
              type === 'popup_failed_to_open' ? '瀏覽器擋住了授權視窗，請允許彈出視窗後重試' : '尚未完成 Google 授權',
            ),
          ),
      })
      .requestAccessToken({ prompt })
  })
}

function dropGrants() {
  grants = []
  useStoragePlace.setState({ isGranted: false, replacedBy: null })
}

// Google Drive is connected before its session opens, so only leaving an account drops the tokens.
useSession.subscribe(({ user }, { user: previous }) => {
  if (previous && user?.id !== previous.id) dropGrants()
})

useConnection.subscribe(({ mode, serverUrl }, previous) => {
  if (mode === previous.mode && serverUrl === previous.serverUrl) return
  dropGrants()
  preparing = undefined
})
