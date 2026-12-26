import { AccessRequiredError, RequestError } from '../shared/errors'
import { driveScope, forgetToken, requireToken } from './google-access'

export const DRIVE_FILES = 'https://www.googleapis.com/drive/v3/files'

const offline = () => new RequestError(0, '無法連線到 Google Drive，請檢查網路後重試')

function refusal(status: number, token: string): Error {
  if (status === 401) {
    void forgetToken(token)
    return new AccessRequiredError()
  }
  return new RequestError(
    status,
    status === 403 ? 'Google Drive 拒絕了這次存取，請確認空間是否足夠' : 'Google Drive 暫時無法使用，請稍後再試',
  )
}

export async function drive(url: string, init: RequestInit = {}): Promise<Response> {
  const token = requireToken(driveScope)
  const response = await fetch(url, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
  }).catch((error) => {
    throw init.signal?.aborted ? error : offline()
  })
  if (response.ok) return response
  throw refusal(response.status, token)
}

export interface Transfer {
  signal?: AbortSignal
  onProgress?: (ratio: number) => void
}

// Only XMLHttpRequest tells how much of an upload has left the device.
export function sendFile(url: string, file: Blob, { signal, onProgress }: Transfer): Promise<{ id: string }> {
  const token = requireToken(driveScope)
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    const request = new XMLHttpRequest()
    const abort = () => request.abort()
    request.open('PUT', url)
    request.responseType = 'json'
    request.setRequestHeader('Authorization', `Bearer ${token}`)
    request.upload.onprogress = ({ loaded, total }) => onProgress?.(loaded / total)
    request.onload = () => (request.status < 300 ? resolve(request.response) : reject(refusal(request.status, token)))
    request.onerror = () => reject(offline())
    request.onabort = () => reject(signal?.reason)
    request.onloadend = () => signal?.removeEventListener('abort', abort)
    signal?.addEventListener('abort', abort)
    request.send(file)
  })
}

export const sendJson = (method: 'POST' | 'PATCH', url: string, body: unknown, headers: Record<string, string> = {}) =>
  drive(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })
