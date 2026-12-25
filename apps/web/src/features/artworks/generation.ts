import {
  artworkPrompt,
  CLAIMED,
  comicCall,
  isWaitingForVideo,
  readImage,
  readOperation,
  readVideo,
  videoCall,
  videoCheckCall,
  VIDEO_EXPIRED,
  type AiMode,
  type ArtworkView,
  type ArtworkKind,
  type DreamView,
  type EncodedMedia,
} from '@dreamer/core'
import { deleteMedia, uploadMedia } from '../../app/drive-files'
import { callAi } from '../../app/ai-client'
import { authorize, driveScope, vertexScope } from '../../app/google-access'
import { fetchServer } from '../../app/server-gateway'
import { AccessRequiredError, isDomainError, messageOf, NoticeError, RequestError } from '../../shared/errors'
import { rememberMedia } from '../../shared/media/media-cache'
import { ownProject, useAiKey } from '../../stores/ai-key'
import { useFinishedVideo, useGenerations, type GenerationPhase } from '../../stores/generations'
import { gateway, onAccountChange, useSession } from '../../stores/session'
import { refreshArtworks, rememberArtwork } from './artwork-cache'

const CHECK_INTERVAL_MS = 10_000
const SLOW_INTERVAL_MS = 60_000
const USUAL_WATCH_MS = 30 * 60_000
const MAX_WATCH_MS = 24 * 3_600_000

interface Run {
  artwork: ArtworkView
  controller: AbortController
  blob?: Blob
  url?: string
}

const runs = new Map<string, Run>()

onAccountChange(() => {
  runs.forEach(({ controller }) => controller.abort())
  runs.clear()
  useGenerations.setState({}, true)
  useFinishedVideo.setState({ artwork: null })
})

const scopesFor = (mode: AiMode) =>
  mode === 'custom' && !useAiKey.getState().key ? [driveScope, vertexScope] : [driveScope]

function show({ artwork, blob }: Run, phase: GenerationPhase, message = '') {
  const isSafe = phase === 'failed' || (artwork.kind === 'video' && artwork.operation !== '' && !blob)
  useGenerations.setState({ [artwork.id]: { artwork, phase, message, atRisk: !isSafe } })
}

function drop(id: string) {
  runs.get(id)?.controller.abort()
  runs.delete(id)
  const { [id]: _removed, ...rest } = useGenerations.getState()
  useGenerations.setState(rest, true)
}

const pause = (signal: AbortSignal, duration = CHECK_INTERVAL_MS) =>
  new Promise<void>((resolve, reject) => {
    const listeners = new AbortController()
    const end = (settle: () => void) => {
      clearTimeout(timer)
      listeners.abort()
      settle()
    }
    const timer = setTimeout(() => end(resolve), duration)
    signal.addEventListener('abort', () => end(() => reject(signal.reason)), { signal: listeners.signal })
    // Timers stand still in a background tab or app, so coming back checks at once.
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.visibilityState === 'visible') end(resolve)
      },
      { signal: listeners.signal },
    )
  })

const decode = ({ data, mimeType }: EncodedMedia) =>
  new Blob([Uint8Array.from(atob(data), (char) => char.charCodeAt(0))], { type: mimeType })

const fileName = ({ kind, created_at }: ArtworkView, { type }: Blob) =>
  `夢貘-${kind === 'comic' ? '漫畫' : '影片'}-${created_at.slice(0, 10)}.${type.split('/')[1]}`

async function store(run: Run) {
  const { artwork, controller, blob } = run
  show(run, 'saving')
  run.url ??= await uploadMedia(blob!, fileName(artwork, blob!), { kind: artwork.kind })
  controller.signal.throwIfAborted()
  rememberMedia(run.url, blob!)
  const finished = await gateway().artworks.finish(artwork.id, run.url)
  drop(artwork.id)
  rememberArtwork(finished)
  if (finished.kind === 'video') useFinishedVideo.setState({ artwork: finished })
}

async function draw(run: Run, description: string) {
  const { artwork, controller } = run
  const { signal } = controller
  const user = useSession.getState().user!
  const response =
    artwork.mode === 'custom'
      ? await callAi(comicCall(ownProject(), artwork, artworkPrompt('comic', description, user.language)), signal)
      : await fetchServer(`ai/artworks/${artwork.id}`, { signal })
  const image = readImage(await response.json())
  if (!image) throw new NoticeError('AI 沒有畫出圖片，請調整夢境內容後再試')
  run.blob = decode(image)
  await store(run)
}

async function film(run: Run, description: string) {
  const { artwork, controller } = run
  const { signal } = controller
  const user = useSession.getState().user!
  let operation = CLAIMED
  if (artwork.mode === 'custom') {
    const call = videoCall(ownProject(), artwork, artworkPrompt('video', description, user.language))
    operation = readOperation(await (await callAi(call, signal)).json())
    if (!operation) throw new NoticeError('AI 沒有開始製作影片，請再試一次')
    signal.throwIfAborted()
    await gateway().artworks.setOperation(artwork.id, operation)
  } else await fetchServer(`ai/artworks/${artwork.id}`, { signal })
  run.artwork = { ...artwork, operation }
  rememberArtwork(run.artwork)
  show(run, 'working')
  await pause(signal)
  await watch(run)
}

function checkVideo({ artwork, controller }: Run): Promise<Response> {
  const { signal } = controller
  if (artwork.mode === 'system') return fetchServer(`ai/artworks/${artwork.id}/check`, { signal })
  return callAi(videoCheckCall(ownProject(), artwork.model, artwork.operation), signal).catch((error) => {
    throw error instanceof RequestError && error.status === 404 ? new NoticeError(VIDEO_EXPIRED) : error
  })
}

const isPassing = (error: unknown) =>
  error instanceof RequestError && (error.status === 0 || error.status === 429 || error.status >= 500)

async function watch(run: Run) {
  const { signal } = run.controller
  show(run, 'working')
  const startedAt = performance.now()
  const elapsed = () => performance.now() - startedAt
  const wait = () => pause(signal, elapsed() < USUAL_WATCH_MS ? CHECK_INTERVAL_MS : SLOW_INTERVAL_MS)
  for (; elapsed() < MAX_WATCH_MS; await wait()) {
    const video = await checkVideo(run)
      .then(async (response) => readVideo(await response.json()))
      .catch((error) => {
        if (signal.aborted || !isPassing(error)) throw error
        return null
      })
    if (!video || video.state === 'running') continue
    if (video.state === 'failed') throw new NoticeError(video.message)
    run.blob = decode(video.media)
    return store(run)
  }
  throw new NoticeError(VIDEO_EXPIRED)
}

const findLatest = async ({ dream_id, id }: ArtworkView) =>
  (await gateway().artworks.list(dream_id)).find((artwork) => artwork.id === id)

async function settleConflict({ artwork, url }: Run) {
  drop(artwork.id)
  const latest = await findLatest(artwork).catch(() => undefined)
  if (url && latest?.url !== url) await deleteMedia(url)
  refreshArtworks(artwork.dream_id)
}

async function markFailed({ artwork }: Run) {
  const latest = await findLatest(artwork)
  if (latest?.status === 'generating') await gateway().artworks.fail(artwork.id)
  refreshArtworks(artwork.dream_id)
}

async function perform(run: Run, work: () => Promise<void>) {
  const { artwork, controller } = run
  runs.set(artwork.id, run)
  show(run, 'working')
  try {
    await work()
  } catch (error) {
    if (controller.signal.aborted) return
    if (error instanceof AccessRequiredError && (run.blob || run.artwork.operation)) {
      show(run, 'blocked', error.message)
    } else if (isDomainError(error, 'conflict', 'not-found')) {
      await settleConflict(run)
    } else if (run.blob) {
      show(run, 'unsaved', messageOf(error))
    } else {
      runs.delete(artwork.id)
      show(run, 'failed', messageOf(error))
      await markFailed(run).catch(() => undefined)
    }
  }
}

const createRun = (artwork: ArtworkView): Run => ({ artwork, controller: new AbortController() })

export async function generateArtwork(dream: DreamView, kind: ArtworkKind) {
  const mode = useSession.getState().user!.ai_mode
  const withKey = mode === 'custom' && ownProject() === null
  await authorize(...scopesFor(mode))
  const artwork = await gateway().artworks.begin({ dreamId: dream.id, kind, mode, withCharacter: false, withKey })
  rememberArtwork(artwork)
  const run = createRun(artwork)
  void perform(run, () => (kind === 'comic' ? draw : film)(run, dream.description))
  return artwork
}

export function resumeVideo(artwork: ArtworkView) {
  if (runs.has(artwork.id) || !isWaitingForVideo(artwork)) return
  const run = createRun(artwork)
  void perform(run, () => watch(run))
}

export async function continueGeneration(id: string) {
  const run = runs.get(id)
  if (!run) return
  await authorize(...scopesFor(run.artwork.mode))
  void perform(run, () => (run.blob ? store(run) : watch(run)))
}

export async function abandonArtwork(artwork: ArtworkView) {
  const url = runs.get(artwork.id)?.url
  drop(artwork.id)
  await markFailed(createRun(artwork))
  if (url) await deleteMedia(url)
}
