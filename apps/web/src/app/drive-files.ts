import { AccessRequiredError, RequestError } from '../shared/errors'
import { driveScope, forgetToken, prepareGoogle, requireToken } from './google-access'

const FILES = 'https://www.googleapis.com/drive/v3/files'
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id'
const FOLDER_NAME = '夢貘'
const FOLDER_TYPE = 'application/vnd.google-apps.folder'

async function drive(url: string, init: RequestInit = {}): Promise<Response> {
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

const postJson = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  drive(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  })

async function findFolder(): Promise<string> {
  const query = new URLSearchParams({
    q: `name='${FOLDER_NAME}' and mimeType='${FOLDER_TYPE}' and trashed=false`,
    fields: 'files(id)',
    pageSize: '1',
  })
  const { files } = await (await drive(`${FILES}?${query}`)).json()
  if (files[0]) return files[0].id
  return (await (await postJson(`${FILES}?fields=id`, { name: FOLDER_NAME, mimeType: FOLDER_TYPE })).json()).id
}

const fileUrl = (driveUrl: string) => `${FILES}/${driveUrl.replace('drive://', '')}`

export const deleteMedia = (driveUrl: string) => drive(fileUrl(driveUrl), { method: 'DELETE' }).catch(() => undefined)

export async function uploadMedia(blob: Blob, name: string, { properties }: { properties?: Record<string, string> } = {}): Promise<string> {
  const [{ mediaReader }, folder] = await Promise.all([prepareGoogle(), findFolder()])
  const session = await postJson(
    UPLOAD,
    { name, mimeType: blob.type, parents: [folder], properties },
    { 'X-Upload-Content-Type': blob.type },
  )
  const { id } = await (await drive(session.headers.get('Location')!, { method: 'PUT', body: blob })).json()
  const driveUrl = `drive://${id}`
  if (!mediaReader) return driveUrl
  try {
    await postJson(`${FILES}/${id}/permissions?sendNotificationEmail=false`, {
      type: 'user',
      role: 'reader',
      emailAddress: mediaReader,
    })
  } catch (error) {
    await deleteMedia(driveUrl)
    throw error
  }
  return driveUrl
}
