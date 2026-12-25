import type { ModelChoice } from './entities'
import { findModel, type Model } from './models'
import type { TextPrompt } from './prompts'

// Without a project a call goes to the Gemini API, where the key stands for the project.
type Project = string | null

// A call without a body is a GET request.
export interface VertexCall {
  model: string
  url: string
  body?: unknown
}

export interface EncodedMedia {
  data: string
  mimeType: string
}

export type VideoState =
  | { state: 'running' }
  | { state: 'failed'; message: string }
  | { state: 'done'; media: EncodedMedia }

const HOST = 'aiplatform.googleapis.com'
export const GEMINI_API = 'https://generativelanguage.googleapis.com/v1beta'
export const VIDEO_EXPIRED = '影片的製作結果已經過期，Google 不再保留它，請再生成一次'
const VIDEO_FAILED = '影片生成失敗'
const VIDEO_REFUSED = 'AI 沒有產生影片，內容可能未通過安全檢查，請調整夢境內容後再試'
const LIST_MARKER = /^(?:[（(]?\d{1,2}(?:[、)）．]|[.:：](?!\d))|[*•]\s+|-(?!\d))/

const modelCall = (project: Project, { id, location }: Model, method: string, body: unknown): VertexCall => {
  if (project === null) return { model: id, url: `${GEMINI_API}/models/${id}:${method}`, body }
  const host = location === 'global' ? HOST : `${location}-${HOST}`
  return {
    model: id,
    url: `https://${host}/v1/projects/${project}/locations/${location}/publishers/google/models/${id}:${method}`,
    body,
  }
}

const interactionCall = (project: Project, { id, location }: Model, path: string, body?: unknown): VertexCall => {
  const base = project === null ? GEMINI_API : `https://${HOST}/v1beta1/projects/${project}/locations/${location}`
  return { model: id, url: `${base}/interactions${path}`, body }
}

const userText = (text: string) => [{ role: 'user', parts: [{ text }] }]

export const textCall = (project: Project, { model }: ModelChoice, { prompt, system }: TextPrompt): VertexCall =>
  modelCall(project, findModel('text', model), 'generateContent', {
    contents: userText(prompt),
    systemInstruction: { parts: [{ text: system }] },
  })

// Counting tokens reaches the project without generating anything.
export const projectCheckCall = (project: string): VertexCall =>
  modelCall(project, findModel('text'), 'countTokens', { contents: userText('夢') })

export const comicCall = (project: Project, { model, options }: ModelChoice, prompt: string): VertexCall =>
  modelCall(project, findModel('comic', model), 'generateContent', {
    contents: userText(prompt),
    generationConfig: {
      responseModalities: ['TEXT', 'IMAGE'],
      imageConfig: { imageSize: options.size, aspectRatio: options.ratio === 'auto' ? undefined : options.ratio },
    },
  })

export function videoCall(project: Project, { model: id, options }: ModelChoice, prompt: string): VertexCall {
  const model = findModel('video', id)
  const { ratio, resolution, seconds, sound } = options
  if (model.api === 'veo') {
    return modelCall(project, model, 'predictLongRunning', {
      instances: [{ prompt }],
      parameters: {
        aspectRatio: ratio,
        resolution,
        durationSeconds: Number(seconds),
        generateAudio: sound === 'on',
        sampleCount: 1,
      },
    })
  }
  // The Gemini API asks for this delivery above 720p, yet still answers a later GET with the data itself.
  const delivery = project === null && resolution === '1080p' ? 'uri' : 'inline'
  return interactionCall(project, model, '', {
    model: model.id,
    background: true,
    input: [{ type: 'text', text: prompt }],
    response_format: [
      { type: 'video', delivery, aspect_ratio: ratio, resolution, duration: `${seconds}s` },
    ],
    generation_config: { video_config: { task: 'text_to_video' } },
  })
}

export function videoCheckCall(project: Project, id: string, operation: string): VertexCall {
  const model = findModel('video', id)
  return model.api === 'veo'
    ? modelCall(project, model, 'fetchPredictOperation', { operationName: operation })
    : interactionCall(project, model, `/${encodeURIComponent(operation)}`)
}

const at = (value: unknown, ...path: (string | number)[]): unknown =>
  path.reduce<unknown>((current, key) => (current as Record<string | number, unknown> | null | undefined)?.[key], value)

const textAt = (value: unknown, ...path: (string | number)[]): string => {
  const text = at(value, ...path)
  return typeof text === 'string' ? text : ''
}

const listAt = (value: unknown, ...path: (string | number)[]): unknown[] => {
  const list = at(value, ...path)
  return Array.isArray(list) ? list : []
}

const partsOf = (answer: unknown) =>
  listAt(answer, 'candidates', 0, 'content', 'parts').filter((part) => at(part, 'thought') !== true)

export const readText = (answer: unknown): string =>
  partsOf(answer)
    .map((part) => textAt(part, 'text').trim())
    .find(Boolean) ?? ''

export const readTitles = (answer: unknown): string[] =>
  readText(answer)
    .split('\n')
    .map((line) => line.trim().replace(LIST_MARKER, '').trim())
    .filter(Boolean)
    .slice(0, 3)

export const readOperation = (answer: unknown): string => textAt(answer, 'name') || textAt(answer, 'id')

export function readImage(answer: unknown): EncodedMedia | null {
  for (const part of partsOf(answer)) {
    const data = textAt(part, 'inlineData', 'data') || textAt(part, 'inline_data', 'data')
    const mimeType = textAt(part, 'inlineData', 'mimeType') || textAt(part, 'inline_data', 'mime_type')
    if (data) return { data, mimeType: mimeType || 'image/png' }
  }
  return null
}

const videoOf = (value: unknown, field: string, mimeField: string): VideoState | null => {
  const data = textAt(value, field)
  return data ? { state: 'done', media: { data, mimeType: textAt(value, mimeField) || 'video/mp4' } } : null
}

function readInteraction(answer: unknown, status: string): VideoState {
  if (status === 'in_progress' || status === 'queued') return { state: 'running' }
  if (status !== 'completed') {
    return { state: 'failed', message: textAt(answer, 'errors', 0, 'message') || VIDEO_FAILED }
  }
  const video = listAt(answer, 'steps')
    .filter((step) => at(step, 'type') === 'model_output')
    .flatMap((step) => listAt(step, 'content'))
    .find((content) => at(content, 'type') === 'video')
  return videoOf(video, 'data', 'mime_type') ?? { state: 'failed', message: VIDEO_REFUSED }
}

export function readVideo(answer: unknown): VideoState {
  const status = textAt(answer, 'status')
  if (status) return readInteraction(answer, status)
  if (at(answer, 'done') !== true) return { state: 'running' }
  if (at(answer, 'error')) return { state: 'failed', message: textAt(answer, 'error', 'message') || VIDEO_FAILED }
  const video = videoOf(at(answer, 'response', 'videos', 0), 'bytesBase64Encoded', 'mimeType')
  if (video) return video
  const isRefused = Number(at(answer, 'response', 'raiMediaFilteredCount')) > 0
  return { state: 'failed', message: isRefused ? VIDEO_REFUSED : VIDEO_FAILED }
}
