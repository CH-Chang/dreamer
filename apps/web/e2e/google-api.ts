import { MODELS } from '@dreamer/core'
import { createFakeDrive } from '../../../packages/storage/test/fake-drive'
import { newcomer } from './names'

export type Outcome = 'success' | 'refusal' | 'slow' | 'quota'

export const readerEmail = 'reader@e2e.test'
export const geminiKey = 'e2e-gemini-key-0123456789'
export const serviceToken = 'service-token'
export const driveToken = (name: string) => `drive-token-${name}`

export const picture =
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAACXBIWXMAAAABAAAAAQBPJcTWAAAAI0lEQVR4nGNkYKhnIAWwkKSaYVQDcYCFSHVwMKqBGEByKAEA5YIAvVQNCjsAAAAASUVORK5CYII='
const clip =
  'GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwEAAAAAAAH8EU2bdLpNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHWTbuMU6uEElTDZ1OsggEjTbuMU6uEHFO7a1OsggHm7AEAAAAAAABZAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmsCrXsYMPQkBNgIxMYXZmNjIuMy4xMDBXQYxMYXZmNjIuMy4xMDBEiYhAf0AAAAAAABZUrmvIrgEAAAAAAAA/14EBc8WIphUvCM4DNg+cgQAitZyDdW5kiIEAhoVWX1ZQOIOBASPjg4QdzWUA4JCwgRC6gRCagQJVsIRVuYEBElTDZ/tzc59jwIBnyJlFo4dFTkNPREVSRIeMTGF2ZjYyLjMuMTAwc3PWY8CLY8WIphUvCM4DNg9nyKFFo4dFTkNPREVSRIeUTGF2YzYyLjExLjEwMCBsaWJ2cHhnyKFFo4hEVVJBVElPTkSHkzAwOjAwOjAwLjUwMDAwMDAwMAAfQ7Z1vueBAKO5gQAAgHACAJ0BKhAAEAAARwiFhYiFhIgCAgJ1qgIMvc4A/v+N5P/9tA//bQP/20D/7aB/jebzWrEAHFO7a5G7j7OBALeK94EB8YIBo/CBAw=='

// One second of a WAV file.
export function silence() {
  const rate = 8000
  const file = Buffer.alloc(44 + rate, 128)
  file.write('RIFF', 0)
  file.writeUInt32LE(36 + rate, 4)
  file.write('WAVEfmt ', 8)
  file.writeUInt32LE(16, 16)
  file.writeUInt16LE(1, 20)
  file.writeUInt16LE(1, 22)
  file.writeUInt32LE(rate, 24)
  file.writeUInt32LE(rate, 28)
  file.writeUInt16LE(1, 32)
  file.writeUInt16LE(8, 34)
  file.write('data', 36)
  file.writeUInt32LE(rate, 40)
  return file
}

interface Script {
  outcomes: Outcome[]
  replaced: Promise<void>
  replace: () => void
}

interface DriveFile {
  mimeType: string
  readers: Set<string>
  properties: object
}

const error = (status: number, message: string) => Response.json({ error: { code: status, message } }, { status })
const thumbnailHost = 'lh3.googleusercontent.com'
const sendPicture = (mimeType = 'image/png') =>
  new Response(Buffer.from(picture, 'base64'), { headers: { 'Content-Type': mimeType } })
const parts = (...list: object[]) => Response.json({ candidates: [{ content: { parts: list } }] })

export function createGoogleApi() {
  const scripts = new Map<string, Script>()
  const files = new Map<string, DriveFile>()
  const ownerOf = (token: string) => token.replace(/^drive-token-/, '')
  const marked = createFakeDrive((token) => ownerOf(token) || null)
  const settled = new Set<string>()

  // Everyone but a newcomer has already chosen a folder, so only the spec about that step meets it.
  const settle = (owner: string) => {
    if (settled.has(owner) || owner.startsWith(newcomer)) return
    settled.add(owner)
    marked.add(owner, { name: '夢貘', appProperties: { dreamer: 'media', chosen: '2026-01-01T00:00:00.000Z' } })
  }

  const scriptFor = (request: string) => [...scripts].find(([key]) => request.includes(key))?.[1]

  const nextOutcome = (request: string): Outcome => {
    const outcomes = scriptFor(request)?.outcomes ?? []
    return (outcomes.length > 1 ? outcomes.shift() : outcomes[0]) ?? 'success'
  }

  const settledOutcome = async (request: string): Promise<Exclude<Outcome, 'slow'>> => {
    const script = scriptFor(request)
    const outcome = nextOutcome(request)
    if (outcome !== 'slow') return outcome
    await script!.replaced
    return settledOutcome(request)
  }

  const checkVideo = (body: string) => {
    const { operationName: name } = JSON.parse(body)
    const outcome = nextOutcome(body)
    if (outcome === 'quota') return error(429, 'Quota exceeded')
    if (outcome === 'slow') return Response.json({ name, done: false })
    if (outcome === 'refusal') return Response.json({ name, done: true, error: { code: 3, message: '內容未通過安全檢查' } })
    return Response.json({
      name,
      done: true,
      response: { videos: [{ bytesBase64Encoded: clip, mimeType: 'video/webm' }] },
    })
  }

  const checkInteraction = (id: string) => {
    const outcome = nextOutcome(id)
    if (outcome === 'quota') return error(429, 'Quota exceeded')
    if (outcome === 'slow') return Response.json({ id, status: 'in_progress' })
    const content = outcome === 'refusal' ? [] : [{ type: 'video', data: clip, mime_type: 'video/webm' }]
    return Response.json({ id, status: 'completed', steps: [{ type: 'model_output', content }] })
  }

  const callVertex = async (pathname: string, body: string) => {
    const interaction = /\/interactions\/(.+)$/.exec(pathname)?.[1]
    if (interaction) return checkInteraction(decodeURIComponent(interaction))
    const method = pathname.split(':')[1]
    if (method === 'fetchPredictOperation') return checkVideo(body)
    if (method === 'countTokens') return Response.json({ totalTokens: 1 })
    const outcome = await settledOutcome(body)
    if (outcome === 'quota') return error(429, 'Quota exceeded')
    const input = JSON.parse(body)
    if (method === 'predictLongRunning') {
      return Response.json(outcome === 'refusal' ? {} : { name: `operations/${input.instances[0].prompt}` })
    }
    if (input.background) {
      return Response.json(outcome === 'refusal' ? {} : { id: input.input[0].text, status: 'in_progress' })
    }
    if (input.generationConfig) {
      return outcome === 'refusal'
        ? parts({ text: '無法產生這張圖片' })
        : parts({ inlineData: { data: picture, mimeType: 'image/png' } })
    }
    if (outcome === 'refusal') return Response.json({ candidates: [] })
    const wantsTitles = input.systemInstruction.parts[0].text.includes('標題')
    return parts({ text: wantsTitles ? '月下潮聲\n沉睡的燈塔\n鯨的歌' : '潤飾後的夢境' })
  }

  const callGemini = (pathname: string, headers: Headers, body: string) => {
    if (headers.get('X-Goog-Api-Key') !== geminiKey) {
      const details = [{ reason: 'API_KEY_INVALID' }]
      return Response.json({ error: { code: 400, status: 'INVALID_ARGUMENT', details } }, { status: 400 })
    }
    if (pathname !== '/v1beta/models') return callVertex(pathname, body)
    const models = MODELS.filter(({ withKey }) => withKey).map(({ id }) => ({ name: `models/${id}` }))
    return Response.json({ models })
  }

  const createFile = (mimeType: string, owner: string, properties = {}) => {
    const id = crypto.randomUUID()
    files.set(id, { mimeType, readers: new Set([owner]), properties })
    return id
  }

  const callDrive = async (method: string, { pathname, searchParams }: URL, headers: Headers, body: string) => {
    const token = headers.get('Authorization')?.replace('Bearer ', '') ?? ''
    const [id, action] = pathname.replace(/^.*\/files\/?/, '').split('/')
    const outcome = await settledOutcome(`${token} ${id}`)
    if (outcome === 'quota') return error(429, 'Rate limit exceeded')
    if (outcome === 'refusal') return error(403, 'The user does not have access')

    if (pathname.startsWith('/upload/')) {
      const uploadId = searchParams.get('upload_id')
      if (uploadId) return Response.json({ id: uploadId })
      const mimeType = /(?:image|video|audio)\/[\w.+-]+/.exec(`${headers.get('X-Upload-Content-Type')} ${body}`)?.[0]
      const fileId = createFile(mimeType ?? 'application/octet-stream', token, JSON.parse(body).properties)
      if (searchParams.get('uploadType') !== 'resumable') return Response.json({ id: fileId })
      return Response.json(null, {
        headers: { Location: `https://www.googleapis.com/upload/drive/v3/files?upload_id=${fileId}` },
      })
    }
    if (!id) {
      return Response.json(
        method === 'GET' ? { files: [] } : { id: createFile('application/vnd.google-apps.folder', token) },
      )
    }

    const file = files.get(id)
    if (!file?.readers.has(token)) return error(404, 'File not found')
    if (action === 'permissions') {
      const { type, role, emailAddress } = JSON.parse(body)
      if (type !== 'user' || role !== 'reader' || emailAddress !== readerEmail) return error(403, 'Unexpected sharing')
      file.readers.add(serviceToken)
      return Response.json({ id: 'permission' })
    }
    if (method === 'DELETE') {
      files.delete(id)
      return new Response(null, { status: 204 })
    }
    if (searchParams.get('alt') !== 'media') {
      return Response.json({ mimeType: file.mimeType, size: '1000', properties: file.properties, thumbnailLink: `https://${thumbnailHost}/${id}=s220` })
    }
    if (file.mimeType.startsWith('image/')) return sendPicture(file.mimeType)
    if (file.mimeType.startsWith('audio/')) return new Response(silence(), { headers: { 'Content-Type': file.mimeType } })
    return new Response(Buffer.from(clip, 'base64'), { headers: { 'Content-Type': file.mimeType } })
  }

  return {
    script(key: string, outcomes: Outcome[]) {
      scripts.get(key)?.replace()
      let replace!: () => void
      const replaced = new Promise<void>((resolve) => (replace = resolve))
      scripts.set(key, { outcomes: [...outcomes], replaced, replace })
    },

    fetch: (async (input, init = {}) => {
      const url = new URL(String(input))
      const body = await new Response(init.body).text()
      if (url.hostname.endsWith('aiplatform.googleapis.com')) return callVertex(url.pathname, body)
      if (url.hostname === 'generativelanguage.googleapis.com') {
        return callGemini(url.pathname, new Headers(init.headers), body)
      }
      if (url.hostname === thumbnailHost) return sendPicture()
      const isMarked = `${url.search} ${body}`.includes('appProperties')
      if (url.hostname === 'sheets.googleapis.com' || url.pathname === '/drive/v3/about' || isMarked) {
        settle(ownerOf(new Headers(init.headers).get('Authorization')?.replace('Bearer ', '') ?? ''))
        return marked.fetcher(String(url), { method: init.method, headers: init.headers, body: body || undefined })
      }
      if (/^(\/upload)?\/drive\/v3\/files/.test(url.pathname)) {
        return callDrive(init.method ?? 'GET', url, new Headers(init.headers), body)
      }
      throw new Error(`Unexpected request to ${url}`)
    }) as typeof fetch,
  }
}
