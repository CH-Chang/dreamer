import { MAX_ATTACHMENT_SIZE, type Attachment, type AttachmentKind } from '@dreamer/core'
import { NoticeError } from '../../shared/errors'
import { shrinkImage } from '../../shared/media/shrink-image'

export interface PreparedFile extends Pick<Attachment, 'kind' | 'name' | 'width' | 'height' | 'seconds'> {
  blob: Blob
  previewUrl: string
  once?: true
}

const MAX_IMAGE_SIDE = 2560
const MAX_NAME_LENGTH = 100
const MB = 1024 ** 2

export const kindNames: Record<AttachmentKind, string> = { image: '圖片', video: '影片', audio: '音訊' }

const audioTypes: Record<string, string> = {
  'audio/webm': 'audio/webm',
  'audio/mp4': 'audio/mp4',
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'audio/mpeg': 'audio/mpeg',
  'audio/mp3': 'audio/mpeg',
  'audio/ogg': 'audio/ogg',
  'audio/wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/x-wav': 'audio/wav',
  'audio/vnd.wave': 'audio/wav',
  'audio/aac': 'audio/aac',
  'audio/x-aac': 'audio/aac',
  'audio/vnd.dlna.adts': 'audio/aac',
}

function requireSize(kind: AttachmentKind, { size }: Blob) {
  if (!size) throw new NoticeError('這個檔案是空的')
  const limit = MAX_ATTACHMENT_SIZE[kind]
  if (size > limit) throw new NoticeError(`${kindNames[kind]}不能超過 ${limit / MB} MB`)
}

const nameWith = (name: string, type: string) =>
  `${name.replace(/\.[^.]*$/, '').slice(0, MAX_NAME_LENGTH) || '圖片'}.${type.split('/')[1].replace('jpeg', 'jpg')}`

function readDetails(kind: 'video' | 'audio', src: string) {
  return new Promise<Pick<PreparedFile, 'width' | 'height' | 'seconds'>>((resolve, reject) => {
    const element = document.createElement(kind)
    element.preload = 'metadata'
    element.onloadedmetadata = () => {
      const { duration } = element
      const { videoWidth, videoHeight } = element as HTMLVideoElement
      resolve({
        ...(Number.isFinite(duration) && { seconds: Math.max(1, Math.round(duration)) }),
        ...(videoWidth && { width: videoWidth, height: videoHeight }),
      })
    }
    element.onerror = () => reject(new NoticeError('這個瀏覽器無法播放這個檔案，請換一個格式'))
    element.src = src
  })
}

async function prepareImage(file: File): Promise<PreparedFile> {
  const isPhoto = /^image\/(jpe?g|hei[cf])$/.test(file.type)
  const { blob, width, height } = await shrinkImage(file, MAX_IMAGE_SIDE, isPhoto ? 'image/jpeg' : 'image/webp')
  requireSize('image', blob)
  const name = nameWith(file.name, blob.type)
  return { kind: 'image', blob, name, width, height, previewUrl: URL.createObjectURL(blob) }
}

async function preparePlayable(kind: 'video' | 'audio', file: File, type: string): Promise<PreparedFile> {
  requireSize(kind, file)
  const blob = file.type === type ? file : new Blob([file], { type })
  const previewUrl = URL.createObjectURL(blob)
  try {
    const details = await readDetails(kind, previewUrl)
    return { kind, blob, name: file.name.slice(-MAX_NAME_LENGTH) || kindNames[kind], previewUrl, ...details }
  } catch (error) {
    URL.revokeObjectURL(previewUrl)
    throw error
  }
}

export async function prepareFile(file: File): Promise<PreparedFile> {
  const type = file.type.split(';')[0].toLowerCase()
  if (type.startsWith('image/')) return prepareImage(file)
  if (type.startsWith('video/')) return preparePlayable('video', file, type)
  if (audioTypes[type]) return preparePlayable('audio', file, audioTypes[type])
  throw new NoticeError('只能傳圖片、影片，以及 MP3、M4A、AAC、WAV、OGG 或 WebM 音訊')
}

export function prepareRecording(blob: Blob, type: string, seconds: number): PreparedFile {
  requireSize('audio', blob)
  const stamp = new Date().toLocaleString('sv-SE').replaceAll(':', '.')
  const extension = type.split('/')[1].replace('mp4', 'm4a')
  return { kind: 'audio', blob, name: `錄音 ${stamp}.${extension}`, seconds, previewUrl: URL.createObjectURL(blob) }
}

export const discardFile = (file: PreparedFile | null) => file && URL.revokeObjectURL(file.previewUrl)
