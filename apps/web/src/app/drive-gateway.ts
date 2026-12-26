import { createLocalGateway, createUsecases, needsTerms, type Gateway, type Usecases, type User } from '@dreamer/core'
import {
  createGoogleRequest,
  createSheetsStore,
  createSpreadsheet,
  diaryTitles,
  findSpreadsheet,
  GoogleApiError,
  prepareSpreadsheet,
  type GetAccessToken,
  type GoogleRequest,
} from '@dreamer/storage/google-sheets'
import { createMemoryCounters } from '@dreamer/storage/memory'
import { AccessRequiredError, NoticeError, RequestError } from '../shared/errors'
import { detectLanguage } from '../shared/languages'
import { useConnection, type DriveProblem } from '../stores/connection'
import { forgetToken } from './google-access'

interface DriveAccount {
  displayName: string
  emailAddress?: string
  photoLink?: string
  permissionId: string
}

export class DiaryTrashedError extends NoticeError {
  constructor() {
    super('試算表「夢貘日記」在 Google 雲端硬碟的垃圾桶裡。請先還原它再重試，或建立新的日記。')
  }
}

export interface OpenDriveOptions {
  replaceTrashed?: boolean
  acceptedTerms?: boolean
  hasFile?: (driveUrl: string) => Promise<boolean>
}

const ACCOUNT = 'https://www.googleapis.com/drive/v3/about?fields=user'
const CACHE_MS = 30_000

const report = (driveProblem: DriveProblem) => useConnection.setState({ driveProblem })

function explain(error: unknown): unknown {
  if (error instanceof TypeError || error instanceof DOMException) {
    return new RequestError(0, '無法連線到 Google，請檢查網路後重試')
  }
  if (!(error instanceof GoogleApiError)) return error
  if (error.status === 401) {
    report('access')
    return new AccessRequiredError()
  }
  if (error.status === 404) {
    report('missing')
    return new RequestError(404, '找不到試算表「夢貘日記」，它可能已被刪除')
  }
  return new RequestError(
    error.status,
    error.status === 403 ? 'Google 拒絕了這次存取，請確認雲端硬碟的權限與空間' : 'Google 試算表暫時無法使用，請稍後再試',
  )
}

function createDriveRequest(getAccessToken: GetAccessToken) {
  const ask = createGoogleRequest(getAccessToken)
  let account: DriveAccount | undefined
  let checkedToken = ''

  const getToken: GetAccessToken = async (rejected) => {
    const token = await getAccessToken(rejected)
    if (token === checkedToken) return token
    const { user } = await ask<{ user: DriveAccount }>(ACCOUNT)
    account ??= user
    if (user.permissionId !== account.permissionId) {
      await forgetToken(token)
      report('access')
      throw new NoticeError(`請改用 ${account.emailAddress ?? account.displayName} 連接 Google Drive`)
    }
    checkedToken = await getAccessToken()
    return checkedToken
  }

  const send = createGoogleRequest(getToken)
  const request: GoogleRequest = async (url, body) => {
    try {
      return await send(url, body)
    } catch (error) {
      throw explain(error)
    }
  }
  return { request, getAccount: () => account! }
}

export async function openDrive(
  getAccessToken: GetAccessToken,
  { replaceTrashed = false, acceptedTerms = false, hasFile }: OpenDriveOptions = {},
): Promise<{ user: User; gateway: Gateway; markLost: Usecases['artworks']['markLost'] }> {
  const { request, getAccount } = createDriveRequest(getAccessToken)
  const found = await findSpreadsheet(request)
  if (found?.trashed && !replaceTrashed) throw new DiaryTrashedError()
  const existing = found && !found.trashed ? found.id : null
  if (!existing && !acceptedTerms) throw needsTerms()
  const spreadsheetId = existing ?? (await createSpreadsheet(request))
  await prepareSpreadsheet(request, spreadsheetId, diaryTitles)

  const store = createSheetsStore(request, spreadsheetId, CACHE_MS, diaryTitles)
  const counters = createMemoryCounters()
  const now = () => new Date()
  const { displayName, emailAddress, photoLink, permissionId } = getAccount()
  // The same account keeps its id in a new spreadsheet, and with it the drafts on this device.
  const accounts = createUsecases({ store, counters, createId: () => `google-${permissionId}`, now })
  const signedIn = await accounts.users.signIn({
    provider: 'google',
    subject: permissionId,
    email: emailAddress ?? null,
    name: displayName,
    photoUrl: photoLink ?? null,
    language: detectLanguage(),
    acceptedTerms,
  })

  const usecases = createUsecases({ store, counters, createId: () => crypto.randomUUID(), now, hasFile, isPersonal: true })
  const isReady = signedIn.default_visibility === 'private' && signedIn.ai_mode === 'custom'
  const user = isReady
    ? signedIn
    : await usecases.users.update(signedIn.id, { default_visibility: 'private', ai_mode: 'custom' })
  return { user, gateway: createLocalGateway(usecases, user.id), markLost: usecases.artworks.markLost }
}
