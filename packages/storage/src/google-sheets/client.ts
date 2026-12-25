export type GetAccessToken = (rejected?: string) => Promise<string>

export class GoogleApiError extends Error {
  override readonly name = 'GoogleApiError'

  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export type GoogleRequest = <T>(url: string, body?: unknown) => Promise<T>

const maxRetries = 3
const timeoutMs = 30_000
const retryableStatuses = new Set([429, 500, 502, 503, 504])
const wait = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds))

const isRetryable = async (response: Response) =>
  retryableStatuses.has(response.status) ||
  (response.status === 403 && /rateLimitExceeded/i.test(await response.text()))

export const createGoogleRequest =
  (
    getAccessToken: GetAccessToken,
    fetcher: typeof fetch = (...args) => fetch(...args),
    pause: (milliseconds: number) => Promise<void> = wait,
  ): GoogleRequest =>
  async <T>(url: string, body?: unknown) => {
    const send = (token: string) =>
      fetcher(url, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      })

    let token = await getAccessToken()
    let renewed = false
    for (let retries = 0; ; ) {
      const response = await send(token)
      if (response.ok) return (await response.json()) as T
      if (response.status === 401 && !renewed) {
        renewed = true
        token = await getAccessToken(token)
      } else if (retries < maxRetries && (await isRetryable(response))) {
        await pause(2 ** retries++ * 1000 + Math.random() * 1000)
      } else {
        throw new GoogleApiError(response.status, `Google API responded with ${response.status}`)
      }
    }
  }
