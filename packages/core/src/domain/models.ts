import type { ModelChoice, ModelKind, ModelOption, ModelOptions } from './entities'

export interface Model {
  id: string
  kind: ModelKind
  api: 'generateContent' | 'veo' | 'interactions'
  location: 'global' | 'us-central1'
  name: string
  description: string
  options: Partial<Record<ModelOption, readonly string[]>>
  defaults: ModelOptions
  // Also offered by the Gemini API, which takes an API key.
  withKey?: boolean
}

const text = { kind: 'text', api: 'generateContent', location: 'global', options: {}, defaults: {} } as const

const comic = {
  kind: 'comic',
  api: 'generateContent',
  location: 'global',
  options: { size: ['1K', '2K', '4K'], ratio: ['auto', '1:1', '3:4', '4:3', '9:16', '16:9'] },
  defaults: { size: '1K', ratio: 'auto' },
  withKey: true,
} as const

const veo = {
  kind: 'video',
  api: 'veo',
  location: 'us-central1',
  options: {
    seconds: ['4', '6', '8'],
    resolution: ['720p', '1080p'],
    ratio: ['16:9', '9:16'],
    sound: ['on', 'off'],
  },
  defaults: { seconds: '8', resolution: '720p', ratio: '16:9', sound: 'on' },
} as const

// The first model of each kind is the default.
export const MODELS: readonly Model[] = [
  { ...text, id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', description: '品質與速度均衡' },
  {
    ...text,
    id: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    description: '理解力最好，用量可能較高',
    withKey: true,
  },
  {
    ...text,
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash-Lite',
    description: '反應快，費用低',
    withKey: true,
  },
  {
    ...text,
    id: 'gemini-3.1-flash-lite',
    name: 'Gemini 3.1 Flash-Lite',
    description: '適合大量使用，節省費用',
    withKey: true,
  },
  { ...comic, id: 'gemini-3.1-flash-image', name: 'Nano Banana 2', description: '品質與費用均衡' },
  { ...comic, id: 'gemini-nano-banana-3', name: 'Nano Banana 3', description: '最新的旗艦，畫面最細緻' },
  { ...comic, id: 'gemini-nano-banana-2.1', name: 'Nano Banana 2.1', description: '較新，品質與費用均衡' },
  { ...comic, id: 'gemini-3-pro-image', name: 'Nano Banana Pro', description: '擅長複雜的畫面' },
  {
    ...comic,
    id: 'gemini-3.1-flash-lite-image',
    name: 'Nano Banana 2 Lite',
    description: '速度最快，只有 1K',
    options: { ...comic.options, size: ['1K'] },
  },
  {
    ...veo,
    id: 'veo-3.1-fast-generate-001',
    name: 'Veo 3.1 Fast',
    description: '製作較快，2027 年 5 月起可能停用',
  },
  { ...veo, id: 'veo-3.1-generate-001', name: 'Veo 3.1', description: '畫質較好，2027 年 5 月起可能停用' },
  {
    id: 'gemini-omni-1.2-flash',
    kind: 'video',
    api: 'interactions',
    location: 'global',
    name: 'Gemini Omni 1.2 Flash',
    description: 'Veo 的後繼，最長 15 秒，一律有聲音',
    options: {
      seconds: ['4', '6', '8', '10', '15'],
      resolution: ['360p', '720p', '1080p'],
      ratio: ['16:9', '9:16'],
    },
    defaults: { seconds: '8', resolution: '720p', ratio: '16:9' },
    withKey: true,
  },
]

export const modelsFor = (kind: ModelKind, withKey = false) =>
  MODELS.filter((model) => model.kind === kind && (model.withKey || !withKey))

export function findModel(kind: ModelKind, id?: string, withKey?: boolean): Model {
  const models = modelsFor(kind, withKey)
  return models.find((model) => model.id === id) ?? models[0]
}

export function fitChoice(kind: ModelKind, choice?: ModelChoice | null, withKey?: boolean): ModelChoice {
  const { id, options, defaults } = findModel(kind, choice?.model, withKey)
  const fitted = (Object.keys(options) as ModelOption[]).map((option) => {
    const value = choice?.options[option]
    return [option, value && options[option]!.includes(value) ? value : defaults[option]]
  })
  return { model: id, options: Object.fromEntries(fitted) }
}

export function isModelChoice(kind: ModelKind, choice: ModelChoice): boolean {
  const { model, options } = fitChoice(kind, choice)
  const given = Object.entries(choice.options)
  return (
    model === choice.model &&
    given.length === Object.keys(options).length &&
    given.every(([option, value]) => options[option as ModelOption] === value)
  )
}
