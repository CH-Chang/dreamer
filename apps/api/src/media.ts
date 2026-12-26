import type { AttachmentKind } from '@dreamer/core'
import { ApiError } from './errors'
import type { ServiceAccount } from './service-account'

export interface MediaStream {
  body: ReadableStream
  status: 200 | 206
  headers: Record<string, string>
}

const typePattern = /^((image|video)\/[a-z0-9.+-]+|audio\/(webm|mp4|mpeg|ogg|wav|aac))$/
const rangePattern = /^bytes=(\d+-\d*|-\d+)$/
const thumbnailWidth = 480

export const mediaIdPattern = /^[\w-]+$/
export const rangeHeaders = ['Content-Length', 'Content-Range', 'Accept-Ranges']

const isMediaType = (type: string) => typePattern.test(type) && !type.startsWith('image/svg')

const typeOf = (response: Response) => response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() ?? ''

const headersFor = (type: string, maxAge: number): Record<string, string> => ({
  'Content-Type': type,
  'Cache-Control': `private, max-age=${maxAge}`,
  Vary: 'Authorization, Cookie',
})

const notFound = () => new ApiError(404, '找不到媒體')

// The same answer for a file that is gone and one that is not for this viewer.
export class MissingMediaError extends ApiError {
  constructor() {
    super(404, '找不到媒體', { reason: 'gone' })
  }
}

function driveError(status: number) {
  if (status === 416) return new ApiError(416, '媒體範圍不正確')
  console.error(`Drive responded with ${status}`)
  return new ApiError(502, '無法讀取媒體，請稍後再試')
}

function thumbnailUrl(link = ''): string | null {
  if (!URL.canParse(link)) return null
  const { protocol, hostname, port, username, password } = new URL(link)
  if (protocol !== 'https:' || port || username || password) return null
  if (!hostname.endsWith('.googleusercontent.com')) return null
  return link.replace(/=s\d+$/, `=w${thumbnailWidth}`)
}

export function createMediaClient({ getAccessToken }: ServiceAccount, fetcher: typeof fetch) {
  const authorization = async () => ({ Authorization: `Bearer ${await getAccessToken()}` })

  const askDrive = async (id: string, query: string, headers: Record<string, string> = {}) =>
    fetcher(`https://www.googleapis.com/drive/v3/files/${id}?${query}&supportsAllDrives=true`, {
      headers: { ...headers, ...(await authorization()) },
    })

  async function exists(id: string): Promise<boolean> {
    const response = await askDrive(id, 'fields=id')
    await response.body?.cancel()
    if (!response.ok && response.status !== 404) throw driveError(response.status)
    return response.ok
  }

  // One stray 404 must not count as a lost file, so Drive is asked again.
  const failure = async (id: string, status: number) =>
    status === 404 && !(await exists(id)) ? new MissingMediaError() : driveError(status)

  async function read(id: string, range = ''): Promise<MediaStream> {
    const response = await askDrive(id, 'alt=media', rangePattern.test(range) ? { Range: range } : {})
    const { status, body } = response
    const type = typeOf(response)
    if (body && (status === 200 || status === 206) && isMediaType(type)) {
      const headers = headersFor(type, 3600)
      // fetch decodes compressed bodies, so the upstream length would be wrong.
      if (!response.headers.has('Content-Encoding')) {
        for (const name of rangeHeaders) {
          const value = response.headers.get(name)
          if (value) headers[name] = value
        }
      }
      return { body, status, headers }
    }

    await body?.cancel()
    throw response.ok ? new ApiError(415, '不支援的媒體格式') : await failure(id, status)
  }

  async function readThumbnail(id: string): Promise<MediaStream> {
    const response = await askDrive(id, 'fields=mimeType,thumbnailLink')
    if (!response.ok) {
      await response.body?.cancel()
      throw await failure(id, response.status)
    }
    const { mimeType, thumbnailLink } = (await response.json()) as { mimeType?: string; thumbnailLink?: string }
    const url = thumbnailUrl(thumbnailLink)
    if (url) {
      const picture = await fetcher(url, { headers: await authorization(), redirect: 'manual' })
      const type = typeOf(picture)
      if (picture.status === 200 && picture.body && type.startsWith('image/') && isMediaType(type)) {
        return { body: picture.body, status: 200, headers: headersFor(type, 86_400) }
      }
      await picture.body?.cancel()
    }
    if (mimeType && /^(video|audio)\//.test(mimeType)) throw notFound()
    return read(id)
  }

  // Only someone who may change a file can leave this mark on it.
  async function readMarked(id: string, mark: 'dreamerAvatar' | 'dreamerMessage', userId: string, fields: string) {
    const response = await askDrive(id, `fields=${fields}`)
    if (!response.ok) await response.body?.cancel()
    if (response.status === 404) return null
    if (!response.ok) throw driveError(response.status)
    const { mimeType = '', size, properties } = (await response.json()) as {
      mimeType?: string
      size?: string
      properties?: Record<string, string>
    }
    if (!isMediaType(mimeType) || properties?.[mark] !== userId) return null
    return { kind: mimeType.split('/')[0] as AttachmentKind, size: Number(size) }
  }

  const isAvatarOf = async (id: string, userId: string) =>
    (await readMarked(id, 'dreamerAvatar', userId, 'mimeType,properties'))?.kind === 'image'

  const findAttachment = (id: string, userId: string) => readMarked(id, 'dreamerMessage', userId, 'mimeType,size,properties')

  return { read, readThumbnail, exists, isAvatarOf, findAttachment }
}
