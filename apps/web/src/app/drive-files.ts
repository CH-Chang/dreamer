import type { ArtworkKind } from '@dreamer/core'
import { findUploadFolder } from './drive-folder'
import { drive, DRIVE_FILES, sendJson } from './drive-request'
import { prepareGoogle } from './google-access'

const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id'

interface UploadOptions {
  kind?: ArtworkKind
  properties?: Record<string, string>
}

const fileUrl = (driveUrl: string) => `${DRIVE_FILES}/${driveUrl.replace('drive://', '')}`

export const deleteMedia = (driveUrl: string) => drive(fileUrl(driveUrl), { method: 'DELETE' }).catch(() => undefined)

export async function uploadMedia(blob: Blob, name: string, { kind, properties }: UploadOptions = {}): Promise<string> {
  const [{ mediaReader }, folder] = await Promise.all([prepareGoogle(), findUploadFolder(kind)])
  const session = await sendJson(
    'POST',
    UPLOAD,
    { name, mimeType: blob.type, parents: [folder], properties },
    { 'X-Upload-Content-Type': blob.type },
  )
  const { id } = await (await drive(session.headers.get('Location')!, { method: 'PUT', body: blob })).json()
  const driveUrl = `drive://${id}`
  if (!mediaReader) return driveUrl
  try {
    await sendJson('POST', `${DRIVE_FILES}/${id}/permissions?sendNotificationEmail=false`, {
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
