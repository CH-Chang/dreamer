import type {
  AiMode,
  ArtworkKind,
  AttachmentKind,
  DreamKind,
  Gender,
  Language,
  ModelKind,
  ReportReason,
  ReportType,
  Visibility,
} from './entities'
import { DomainError } from './errors'
import { isHandle, normalizeHandle } from './handles'
import { GENDERS } from './matching'
import { REGION_KEYS, type Region } from './regions'

export const MAX_TEXT_LENGTH = 50_000
export const MAX_BIO_LENGTH = 160
export const MAX_MESSAGE_LENGTH = 2_000
export const MAX_REPORT_NOTE_LENGTH = 500
export const MAX_ATTACHMENT_SIZE: Record<AttachmentKind, number> = {
  image: 20 * 1024 ** 2,
  video: 100 * 1024 ** 2,
  audio: 25 * 1024 ** 2,
}

const invalid = (message: string) => new DomainError('invalid', message)

const isOneOf =
  <T extends string>(...allowed: T[]) =>
  (value: unknown): value is T =>
    allowed.includes(value as T)

const matches =
  (pattern: RegExp) =>
  (value: unknown): value is string =>
    typeof value === 'string' && pattern.test(value)

const isIsoDate = matches(/^\d{4}-\d{2}-\d{2}$/)
const isGooglePicture = matches(/^https:\/\/lh\d+\.googleusercontent\.com\/[\w\-./=]+$/)

export const isAiMode = isOneOf<AiMode>('system', 'custom')
export const isArtworkKind = isOneOf<ArtworkKind>('comic', 'video')
export const isModelKind = isOneOf<ModelKind>('text', 'comic', 'video')
export const isDreamKind = isOneOf<DreamKind>('night', 'nap')
export const isLanguage = isOneOf<Language>('zh-TW', 'en-US', 'zh-CN')
export const isVisibility = isOneOf<Visibility>('public', 'private')
export const isAttachmentKind = isOneOf<AttachmentKind>('image', 'video', 'audio')
export const isReportType = isOneOf<ReportType>('user', 'message', 'comment')
export const isReportReason = isOneOf<ReportReason>('spam', 'harassment', 'sexual', 'illegal', 'other')
export const isGender = isOneOf<Gender>(...GENDERS)
export const isRegion = isOneOf<Region>(...REGION_KEYS)
export const isGcpProject = matches(/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/)
export const isOpeningKey = matches(/^[\w-]{16,64}$/)
export const isDriveUrl = matches(/^drive:\/\/[\w-]+$/)
export const isAvatarUrl = (value: unknown): value is string =>
  value === '' || isDriveUrl(value) || isGooglePicture(value)

export function requireValid<T>(value: unknown, isValid: (value: unknown) => value is T, label: string): T {
  if (!isValid(value)) throw invalid(`${label}不正確`)
  return value
}

export function requireString(value: unknown, label: string, maxLength = MAX_TEXT_LENGTH): string {
  if (typeof value !== 'string') throw invalid(`${label}不正確`)
  if (value.length > maxLength) throw invalid(`${label}不可超過 ${maxLength} 個字`)
  return value
}

export function requireText(value: unknown, label: string): string {
  const text = requireString(value, label)
  if (!text.trim()) throw invalid(`${label}不可為空`)
  return text
}

export const requireHandle = (value: unknown): string =>
  requireValid(normalizeHandle(requireString(value, 'ID')), isHandle, 'ID')

export function requireTexts(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string')) throw invalid(`${label}不正確`)
  requireString(JSON.stringify(value), label)
  return value
}

export function requireChoices<T>(value: unknown, isValid: (value: unknown) => value is T, label: string): T[] {
  if (!Array.isArray(value)) throw invalid(`${label}不正確`)
  return [...new Set(value.map((item) => requireValid(item, isValid, label)))]
}

export function requireDate(value: unknown): string {
  const time = isIsoDate(value) ? Date.parse(`${value}T00:00:00Z`) : NaN
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) throw invalid('日期不正確')
  return value as string
}

// One day ahead covers every time zone.
export function requirePastDate(value: unknown, now: Date): string {
  const date = requireDate(value)
  if (Date.parse(date) > now.getTime() + 86_400_000) throw invalid('日期不可晚於今天')
  return date
}

export function requireCount(value: unknown, label: string): number {
  if (!Number.isInteger(value) || (value as number) < 0) throw invalid(`${label}必須是不小於 0 的整數`)
  return value as number
}

export type Validators<T> = { [K in keyof T]?: (value: unknown) => T[K] }

export function applyPatch<T extends object>(current: T, patch: NoInfer<Partial<T>>, validators: Validators<T>): T {
  const result = { ...current }
  for (const field of Object.keys(validators) as (keyof T)[]) {
    if (patch[field] !== undefined) result[field] = validators[field]!(patch[field])
  }
  return result
}
