import { AccessRequiredError, RequestError } from '../shared/errors'
import { driveScope, forgetToken, requireToken } from './google-access'

export const DRIVE_FILES = 'https://www.googleapis.com/drive/v3/files'

export async function drive(url: string, init: RequestInit = {}): Promise<Response> {
  const token = requireToken(driveScope)
  const response = await fetch(url, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
  }).catch(() => {
    throw new RequestError(0, '無法連線到 Google Drive，請檢查網路後重試')
  })
  if (response.ok) return response
  if (response.status === 401) {
    void forgetToken(token)
    throw new AccessRequiredError()
  }
  throw new RequestError(
    response.status,
    response.status === 403 ? 'Google Drive 拒絕了這次存取，請確認空間是否足夠' : 'Google Drive 暫時無法使用，請稍後再試',
  )
}

export const sendJson = (method: 'POST' | 'PATCH', url: string, body: unknown, headers: Record<string, string> = {}) =>
  drive(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
