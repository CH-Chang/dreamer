import { RequestError } from '../shared/errors'
import { findUploadFolder, type Subfolder } from './drive-folder'
import { drive, DRIVE_FILES, sendFile, sendJson, type Transfer } from './drive-request'
import { prepareGoogle } from './google-access'

const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id'

interface UploadOptions extends Transfer {
  kind?: Subfolder
  properties?: Record<string, string>
}

const fileUrl = (driveUrl: string) => `${DRIVE_FILES}/${driveUrl.replace('drive://', '')}`

// Tells whether the file is gone.
export const deleteMedia = (driveUrl: string): Promise<boolean> =>
  drive(fileUrl(driveUrl), { method: 'DELETE' }).then(
    () => true,
    (error) => error instanceof RequestError && error.status === 404,
  )

export async function uploadMedia(blob: Blob, name: string, { kind, properties, ...transfer }: UploadOptions = {}): Promise<string> {
  const [{ mediaReader }, folder] = await Promise.all([prepareGoogle(), findUploadFolder(kind)])
  const session = await sendJson(
    'POST',
    UPLOAD,
    { name, mimeType: blob.type, parents: [folder], properties },
    { 'X-Upload-Content-Type': blob.type },
  )
  transfer.signal?.throwIfAborted()
  const address = session.headers.get('Location')!
  const { id } = transfer.onProgress
    ? await sendFile(address, blob, transfer)
    : await (await drive(address, { method: 'PUT', body: blob })).json()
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
