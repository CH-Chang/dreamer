import { DomainError, type Usecases } from '@dreamer/core'
import { isNative } from '../platform/native'
import { AccessRequiredError, asksForConsent, NoticeError, RequestError } from '../shared/errors'
import { refreshResources } from '../shared/resource'
import { restoreAiKey, useAiKey } from '../stores/ai-key'
import { useConnection } from '../stores/connection'
import { useSession } from '../stores/session'
import { openDrive, type OpenDriveOptions } from './drive-gateway'
import { authorize, driveScope, findToken, forgetToken, requestAccess, requireToken } from './google-access'

const FILES = 'https://www.googleapis.com/drive/v3/files'
const THUMBNAIL_SIZE = 640

let renewing: Promise<void> | null = null
let markLost: Usecases['artworks']['markLost'] | null = null

async function renew() {
  // Google opens a window even for a silent renewal, and browsers allow that only right after a click.
  if (!isNative && !navigator.userActivation?.isActive) throw new AccessRequiredError()
  await requestAccess([driveScope], 'none')
}

export async function getDriveToken(rejected?: string): Promise<string> {
  const token = findToken(driveScope)
  if (token && token !== rejected) return token
  renewing ??= (token ? forgetToken(token) : Promise.resolve()).then(renew).finally(() => {
    renewing = null
  })
  try {
    await renewing
  } catch {
    if (!navigator.onLine) throw new RequestError(0, '無法連線到 Google，請檢查網路後重試')
    useConnection.setState({ driveProblem: 'access' })
    throw new AccessRequiredError()
  }
  return requireToken(driveScope)
}

async function openSession(options?: OpenDriveOptions) {
  const { user, gateway, markLost: mark } = await openDrive(getDriveToken, { ...options, hasFile })
  markLost = mark
  await restoreAiKey(user.id)
  const hasAi = Boolean(useAiKey.getState().key || user.custom_gcp_project_id)
  useConnection.setState(({ aiOffered }) => ({ driveOpened: true, driveProblem: null, aiOffered: aiOffered || hasAi }))
  useSession.getState().open(user, gateway)
}

export async function connectDrive(options?: OpenDriveOptions) {
  await authorize(driveScope)
  await openSession(options)
}

export async function reconnectDrive() {
  await authorize(driveScope)
  refreshResources('')
}

// A web page holds its token in memory only, so after a reload the person connects again with one click.
export async function restoreDriveSession() {
  const { close } = useSession.getState()
  if (!isNative || !useConnection.getState().driveOpened) return close()
  try {
    await openSession()
  } catch (error) {
    if (!(error instanceof AccessRequiredError) && !asksForConsent(error)) throw error
    close()
  }
}

async function askDrive(url: string): Promise<Response> {
  const send = (token: string) =>
    fetch(url, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {
      throw new RequestError(0, '無法連線到 Google Drive，請檢查網路後重試')
    })
  const token = await getDriveToken()
  const response = await send(token)
  return response.status === 401 ? send(await getDriveToken(token)) : response
}

const unavailable = (status: number) => new RequestError(status, 'Google Drive 暫時無法使用，請稍後再試')

const addressOf = (driveUrl: string) => `${FILES}/${driveUrl.replace('drive://', '')}`

async function hasFile(driveUrl: string): Promise<boolean> {
  const { ok, status } = await askDrive(`${addressOf(driveUrl)}?fields=id`)
  if (!ok && status !== 404) throw unavailable(status)
  return ok
}

async function readFile(driveUrl: string, query: string): Promise<Response> {
  const response = await askDrive(`${addressOf(driveUrl)}?${query}`)
  if (response.ok) return response
  if (response.status !== 404 || (await hasFile(driveUrl))) throw unavailable(response.status)
  await markLost?.(driveUrl)
  throw new DomainError('not-found', '在你的 Google Drive 找不到這個檔案', 'gone')
}

export async function readDriveMedia(url: string): Promise<Response> {
  const [driveUrl, size] = url.split('?')
  if (size) {
    const answer = await readFile(driveUrl, 'fields=mimeType,thumbnailLink')
    const { mimeType, thumbnailLink }: { mimeType: string; thumbnailLink?: string } = await answer.json()
    const address = thumbnailLink?.replace(/=s\d+$/, `=s${THUMBNAIL_SIZE}`)
    const thumbnail = address ? await fetch(address).catch(() => null) : null
    if (thumbnail?.ok) return thumbnail
    if (mimeType.startsWith('video/')) throw new NoticeError('這部影片還沒有預覽圖')
  }
  return readFile(driveUrl, 'alt=media')
}
