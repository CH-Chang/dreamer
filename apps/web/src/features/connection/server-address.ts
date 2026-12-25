import { NoticeError } from '../../shared/errors'

const TIMEOUT_MS = 10_000

const isLocal = (hostname: string) => ['localhost', '127.0.0.1', '[::1]'].includes(hostname)

export function normalizeServerUrl(input: string): string {
  const text = input.trim()
  const hasScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(text)
  const address = hasScheme ? text : `${/^(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(text) ? 'http' : 'https'}://${text}`
  const url = URL.canParse(address) ? new URL(address) : null
  if (!url?.hostname || url.username || url.password) throw new NoticeError('網址格式不正確')
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocal(url.hostname))) {
    throw new NoticeError('為了保護你的夢，只能連線到 https 網址')
  }
  return url.origin
}

async function read(url: string): Promise<Record<string, unknown> | null> {
  const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => {
    throw new NoticeError('連不到伺服器，請檢查網址與網路，並確認伺服器允許這個網站連線')
  })
  return response.ok ? response.json().catch(() => null) : null
}

export async function findServer(input: string): Promise<string> {
  const server = normalizeServerUrl(input)
  const [health, config] = await Promise.all([read(`${server}/api/health`), read(`${server}/api/config`)])
  if (health?.ok !== true || typeof config?.googleClientId !== 'string' || typeof config.mediaReader !== 'string') {
    throw new NoticeError('這個網址不是夢貘伺服器')
  }
  return server
}
