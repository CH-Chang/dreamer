import { describe, expect, it } from 'vitest'
import {
  artworkPrompt,
  comicCall,
  fitChoice,
  isAvatarUrl,
  isDriveUrl,
  isGcpProject,
  MODELS,
  polishPrompt,
  readImage,
  readOperation,
  readText,
  readTitles,
  readVideo,
  requireDate,
  textCall,
  videoCall,
  videoCheckCall,
  type ModelKind,
} from '../src'
import { quotaPeriods } from '../src/domain/quotas'
import { fitChanges } from '../src/domain/edit-log'

const answer = (...parts: unknown[]) => ({ candidates: [{ content: { parts } }] })

const malformed = [
  null,
  undefined,
  '',
  'text',
  42,
  [],
  {},
  { candidates: null },
  { candidates: [] },
  { candidates: [null] },
  { candidates: [{ finishReason: 'SAFETY' }] },
  { candidates: [{ content: { parts: 'x' } }] },
  answer(null, 7, {}, { text: 5 }, { inlineData: null }, { inlineData: { data: 1 } }),
]

describe('Vertex answers', () => {
  it.each(malformed.map((value) => [JSON.stringify(value), value]))('reads nothing from %s', (_, value) => {
    expect(readText(value)).toBe('')
    expect(readTitles(value)).toEqual([])
    expect(readImage(value)).toBeNull()
    expect(readOperation(value)).toBe('')
    expect(readVideo(value)).toEqual({ state: 'running' })
  })

  it('strips list markers from titles but keeps numbers that belong to them', () => {
    expect(readTitles(answer({ text: '1. 月海\n\n（2）飛行\n- 樓梯\n第四個' }))).toEqual(['月海', '飛行', '樓梯'])
    expect(readTitles(answer({ text: '3:15 的火車\n* 潮汐\n2、霧' }))).toEqual(['3:15 的火車', '潮汐', '霧'])
    expect(readTitles(answer({ text: '-5 度的夏天\n1.5 個月亮\n2046' }))).toEqual(['-5 度的夏天', '1.5 個月亮', '2046'])
  })

  it('finds the image after text in either naming style', () => {
    const text = { text: 'here' }
    expect(readImage(answer(text, { inlineData: { data: 'eA==', mimeType: 'image/webp' } }))).toEqual({
      data: 'eA==',
      mimeType: 'image/webp',
    })
    expect(readImage(answer(text, { inline_data: { data: 'eA==', mime_type: 'image/jpeg' } }))?.mimeType).toBe('image/jpeg')
    expect(readImage(answer({ inlineData: { data: 'eA==' } }))?.mimeType).toBe('image/png')
  })

  it('skips the thoughts of the model', () => {
    const thought = { thought: true, text: 'hm', inlineData: { data: 'draft' } }
    expect(readText(answer(thought, { text: '月海' }))).toBe('月海')
    expect(readImage(answer(thought, { inlineData: { data: 'eA==' } }))?.data).toBe('eA==')
  })

  it('reads a finished video of each family', () => {
    const done = { state: 'done', media: { data: 'eA==', mimeType: 'video/mp4' } }
    expect(readVideo({ done: true, response: { videos: [{ bytesBase64Encoded: 'eA==' }] } })).toEqual(done)
    const steps = [
      { type: 'user_input', content: [{ type: 'text', text: 'x' }] },
      { type: 'thought', summary: [] },
      { type: 'model_output', content: [{ type: 'video', data: 'eA==', mime_type: 'video/mp4' }] },
    ]
    expect(readVideo({ status: 'completed', steps })).toEqual(done)
    expect(readVideo({ status: 'in_progress' })).toEqual({ state: 'running' })
  })

  it.each([
    [{ done: true, response: { raiMediaFilteredCount: 1, raiMediaFilteredReasons: ['Support codes: 1'] } }],
    [{ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'no' }] }] }],
    [{ status: 'completed' }],
  ])('explains a refused video: %j', (value) => {
    expect(readVideo(value)).toMatchObject({ state: 'failed', message: expect.stringContaining('安全檢查') })
  })

  it.each([
    [{ done: true, error: { message: 'blocked' } }, 'blocked'],
    [{ done: true, error: {} }, '影片生成失敗'],
    [{ done: true }, '影片生成失敗'],
    [{ done: true, response: null }, '影片生成失敗'],
    [{ done: true, response: { videos: [] } }, '影片生成失敗'],
    [{ done: true, response: { videos: [{ bytesBase64Encoded: 5 }] } }, '影片生成失敗'],
    [{ status: 'failed', errors: [{ message: 'blocked' }] }, 'blocked'],
    [{ status: 'cancelled' }, '影片生成失敗'],
  ])('reports a video finished without data as failed: %j', (value, message) => {
    expect(readVideo(value)).toEqual({ state: 'failed', message })
  })

  it('reads the operation name', () => {
    expect(readOperation({ name: 'operations/1' })).toBe('operations/1')
    expect(readOperation({ id: 'v1_abc', status: 'in_progress' })).toBe('v1_abc')
  })
})

describe('Vertex requests', () => {
  const models = 'projects/my-project/locations/global/publishers/google/models'
  const choices = (kind: ModelKind) =>
    MODELS.filter((model) => model.kind === kind).map((model) => fitChoice(kind, { model: model.id, options: {} }))

  it.each(choices('text'))('asks $model for text', (choice) => {
    expect(textCall('my-project', choice, { prompt: '月海', system: '命名' })).toEqual({
      model: choice.model,
      url: `https://aiplatform.googleapis.com/v1/${models}/${choice.model}:generateContent`,
      body: {
        contents: [{ role: 'user', parts: [{ text: '月海' }] }],
        systemInstruction: { parts: [{ text: '命名' }] },
      },
    })
    expect(polishPrompt(' 月海 ').prompt).toBe('月海')
  })

  it.each(choices('comic'))('asks $model for a picture', ({ model, options }) => {
    const call = comicCall('my-project', { model, options: { ...options, ratio: '3:4' } }, 'x')
    expect(call.url).toBe(`https://aiplatform.googleapis.com/v1/${models}/${model}:generateContent`)
    expect(call.body).toEqual({
      contents: [{ role: 'user', parts: [{ text: 'x' }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { imageSize: '1K', aspectRatio: '3:4' } },
    })
    expect(JSON.stringify(comicCall('my-project', { model, options }, 'x').body)).not.toContain('aspectRatio')
  })

  it.each(['veo-3.1-fast-generate-001', 'veo-3.1-generate-001'])('asks %s for a video', (model) => {
    const base = `https://us-central1-aiplatform.googleapis.com/v1/projects/my-project/locations/us-central1/publishers/google/models/${model}`
    const options = { seconds: '6', resolution: '1080p', ratio: '9:16', sound: 'off' }
    expect(videoCall('my-project', { model, options }, 'x')).toEqual({
      model,
      url: `${base}:predictLongRunning`,
      body: {
        instances: [{ prompt: 'x' }],
        parameters: {
          aspectRatio: '9:16',
          resolution: '1080p',
          durationSeconds: 6,
          generateAudio: false,
          sampleCount: 1,
        },
      },
    })
    expect(videoCheckCall('my-project', model, 'op')).toEqual({
      model,
      url: `${base}:fetchPredictOperation`,
      body: { operationName: 'op' },
    })
  })

  it('asks Omni for a video in the background and reads it by id', () => {
    const model = 'gemini-omni-1.2-flash'
    const url = 'https://aiplatform.googleapis.com/v1beta1/projects/my-project/locations/global/interactions'
    const options = { seconds: '15', resolution: '1080p', ratio: '9:16' }
    expect(videoCall('my-project', { model, options }, 'x')).toEqual({
      model,
      url,
      body: {
        model,
        background: true,
        input: [{ type: 'text', text: 'x' }],
        response_format: [
          { type: 'video', delivery: 'inline', aspect_ratio: '9:16', resolution: '1080p', duration: '15s' },
        ],
        generation_config: { video_config: { task: 'text_to_video' } },
      },
    })
    expect(videoCheckCall('my-project', model, 'v1/a?b')).toEqual({ model, url: `${url}/v1%2Fa%3Fb`, body: undefined })
  })
})

describe('Gemini API requests', () => {
  const api = 'https://generativelanguage.googleapis.com/v1beta'

  it('names no project and keeps the body of Vertex', () => {
    const text = { model: 'gemini-3.8-flash', options: {} }
    const prompt = { prompt: '月海', system: '命名' }
    expect(textCall(null, text, prompt)).toEqual({
      ...textCall('my-project', text, prompt),
      url: `${api}/models/gemini-3.8-flash:generateContent`,
    })
    const comic = fitChoice('comic', null, true)
    expect(comicCall(null, comic, 'x')).toEqual({
      ...comicCall('my-project', comic, 'x'),
      url: `${api}/models/${comic.model}:generateContent`,
    })
  })

  it.each([
    ['720p', 'inline'],
    ['1080p', 'uri'],
  ])('delivers a %s video %s', (resolution, delivery) => {
    const choice = { model: 'gemini-omni-1.2-flash', options: { seconds: '8', resolution, ratio: '16:9' } }
    expect(videoCall(null, choice, 'x')).toMatchObject({
      url: `${api}/interactions`,
      body: { background: true, response_format: [{ delivery, resolution }] },
    })
    expect(videoCheckCall(null, choice.model, 'v1_abc').url).toBe(`${api}/interactions/v1_abc`)
  })
})

it('writes artwork prompts in the user language', () => {
  expect(artworkPrompt('comic', 'Mars', 'zh-TW')).toBe('夢境連環漫畫插畫風格：Mars')
  expect(artworkPrompt('comic', 'Mars', 'zh-CN')).toBe('梦境连环漫画插画风格：Mars')
  expect(artworkPrompt('comic', 'Mars', 'en-US')).toBe('Dream comic illustration style: Mars')
  expect(artworkPrompt('video', 'Mars', 'zh-TW')).toBe('夢境般唯美電影鏡頭場景：Mars')
  expect(artworkPrompt('video', 'Mars', 'en-US')).toBe('Dream-like cinematic scene: Mars')
})

it.each([
  [isGcpProject, ['my-project', 'abc123'], ['', 'short', '../evil', 'My-project', 'project-', '1project', 'a'.repeat(31), null]],
  [isDriveUrl, ['drive://a_B-1'], ['', 'drive://', 'drive://a/b', 'drive://a?b', 'https://a', 3]],
  [isAvatarUrl, ['', 'drive://abc', 'https://lh3.googleusercontent.com/a/ACg8oc_x-1=s96-c'], ['https://a.b/c.png', 'http://a.b', 'javascript:alert(1)', 'data:image/png;base64,eA==', null]],
] as const)('%o accepts only safe values', (isValid, good, bad) => {
  for (const value of good) expect(isValid(value)).toBe(true)
  for (const value of bad) expect(isValid(value)).toBe(false)
})

it('accepts only real calendar dates', () => {
  expect(requireDate('2028-02-29')).toBe('2028-02-29')
  for (const bad of ['2026-02-29', '2026-13-01', '2026-8-1', '', undefined]) {
    expect(() => requireDate(bad)).toThrow('日期不正確')
  }
})

it('ends quota periods at midnight in Taipei', () => {
  const month = { name: '2026-08', endsAt: Date.parse('2026-08-31T16:00:00Z') }
  expect(quotaPeriods(new Date('2026-08-31T15:59:59.999Z'))).toEqual({ day: { ...month, name: '2026-08-31' }, month })
  expect(quotaPeriods(new Date('2026-12-31T16:00:00.000Z'))).toEqual({
    day: { name: '2027-01-01', endsAt: Date.parse('2027-01-01T16:00:00Z') },
    month: { name: '2027-01', endsAt: Date.parse('2027-01-31T16:00:00Z') },
  })
})

it('shortens a long edit log to fit one sheet cell', () => {
  const fitted = fitChanges({ description: { from: 'a'.repeat(50_000), to: '"'.repeat(50_000) } })
  expect(JSON.stringify(fitted).length).toBeLessThanOrEqual(50_000)
  expect(fitted.description.from).toMatch(/^a+…$/)
})
