import { save, VIDEO_EXPIRED, type ArtworkKind, type DreamView } from '@dreamer/core'
import { act, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AccessRequiredError, NoticeError, RequestError } from '../../../shared/errors'
import { useAiKey } from '../../../stores/ai-key'
import { hasWorkAtRisk, useFinishedVideo, useGenerations } from '../../../stores/generations'
import { gateway, useSession } from '../../../stores/session'
import { createLocalApp } from '../../../test/local-app'
import { abandonArtwork, continueGeneration, generateArtwork, resumeVideo } from '../generation'

const { authorize, callAi, fetchServer, uploadMedia, deleteMedia } = vi.hoisted(() => ({
  callAi: vi.fn(),
  authorize: vi.fn(),
  fetchServer: vi.fn(),
  uploadMedia: vi.fn(),
  deleteMedia: vi.fn(),
}))
vi.mock('../../../app/google-access', () => ({ authorize, driveScope: 'drive', vertexScope: 'vertex' }))
vi.mock('../../../app/server-gateway', () => ({ fetchServer }))
vi.mock('../../../app/ai-client', () => ({ callAi }))
vi.mock('../../../app/drive-files', () => ({ uploadMedia, deleteMedia }))

const picture = () =>
  Response.json({
    candidates: [{ content: { parts: [{ inlineData: { data: btoa('picture'), mimeType: 'image/png' } }] } }],
  })
const clip = () =>
  Response.json({ done: true, response: { videos: [{ bytesBase64Encoded: btoa('clip'), mimeType: 'video/mp4' }] } })

const only = () => Object.values(useGenerations.getState())[0]
const phase = (expected: string | undefined) => waitFor(() => expect(only()?.phase).toBe(expected))

describe('artwork generation', () => {
  let app: ReturnType<typeof createLocalApp>
  let dream: DreamView

  const start = (kind: ArtworkKind) => generateArtwork(dream, kind)
  const list = () => gateway().artworks.list(dream.id)

  beforeEach(async () => {
    vi.resetAllMocks()
    app = createLocalApp()
    app.signOut()
    await app.signIn('ann')
    dream = await app.dream('ann')
    uploadMedia.mockResolvedValue('drive://file')
  })

  afterEach(() => vi.useRealTimers())

  it('draws, uploads and records a comic', async () => {
    fetchServer.mockResolvedValue(picture())
    const { id } = await start('comic')
    expect(hasWorkAtRisk()).toBe(true)
    await phase(undefined)
    expect(authorize).toHaveBeenCalledWith('drive')
    expect(fetchServer).toHaveBeenCalledWith(`ai/artworks/${id}`, expect.anything())
    expect(await list()).toMatchObject([{ id, status: 'done', url: 'drive://file' }])
    expect(hasWorkAtRisk()).toBe(false)
  })

  it('begins nothing without the permission', async () => {
    authorize.mockRejectedValue(new NoticeError('尚未完成 Google 授權'))
    await expect(start('comic')).rejects.toThrow('尚未完成 Google 授權')
    expect(await list()).toEqual([])
  })

  it('records a failure and gives the quota back', async () => {
    fetchServer.mockRejectedValue(new RequestError(502, 'AI 服務忙碌中'))
    await start('comic')
    await phase('failed')
    expect(only().message).toBe('AI 服務忙碌中')
    await waitFor(async () => expect(await list()).toMatchObject([{ status: 'failed' }]))
    expect(await gateway().artworks.usage('comic')).toMatchObject({ daily: 0 })
  })

  it('explains an answer without a picture', async () => {
    fetchServer.mockResolvedValue(Response.json({ candidates: [] }))
    await start('comic')
    await phase('failed')
    expect(only().message).toContain('沒有畫出圖片')
  })

  it('keeps the picture when the upload fails and saves it again without drawing', async () => {
    fetchServer.mockResolvedValue(picture())
    uploadMedia.mockRejectedValueOnce(new NoticeError('上傳失敗'))
    const { id } = await start('comic')
    await phase('unsaved')
    expect(hasWorkAtRisk()).toBe(true)
    await continueGeneration(id)
    await phase(undefined)
    expect(fetchServer).toHaveBeenCalledTimes(1)
    expect(await list()).toMatchObject([{ status: 'done' }])
  })

  it('waits for a new permission before saving', async () => {
    fetchServer.mockResolvedValue(picture())
    uploadMedia.mockRejectedValueOnce(new AccessRequiredError())
    const { id } = await start('comic')
    await phase('blocked')
    await continueGeneration(id)
    await phase(undefined)
    expect(await list()).toMatchObject([{ status: 'done' }])
  })

  it('removes the upload when the artwork was given up elsewhere', async () => {
    let finishUpload!: (url: string) => void
    fetchServer.mockResolvedValue(picture())
    uploadMedia.mockReturnValue(new Promise((resolve) => (finishUpload = resolve)))
    const { id } = await start('comic')
    await phase('saving')
    await gateway().artworks.fail(id)
    finishUpload('drive://orphan')
    await waitFor(() => expect(deleteMedia).toHaveBeenCalledWith('drive://orphan'))
  })

  it('gives up on request', async () => {
    fetchServer.mockResolvedValue(picture())
    uploadMedia.mockRejectedValue(new NoticeError('上傳失敗'))
    const artwork = await start('comic')
    await phase('unsaved')
    await abandonArtwork(artwork)
    expect(only()).toBeUndefined()
    expect(await list()).toMatchObject([{ status: 'failed' }])
  })

  it('stops everything when the account changes', async () => {
    let answer!: (response: Response) => void
    fetchServer.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    await start('comic')
    act(() => app.signOut())
    expect(only()).toBeUndefined()
    answer(picture())
    await Promise.resolve()
    expect(uploadMedia).not.toHaveBeenCalled()
  })

  it('checks a video until it is done and rides out short failures', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    fetchServer
      .mockResolvedValueOnce(Response.json({ started: true }))
      .mockResolvedValueOnce(Response.json({ done: false }))
      .mockRejectedValueOnce(new RequestError(502, '忙碌'))
      .mockResolvedValueOnce(clip())
    await start('video')
    await waitFor(() => expect(hasWorkAtRisk()).toBe(false))
    await vi.advanceTimersByTimeAsync(31_000)
    await phase(undefined)
    expect(fetchServer).toHaveBeenCalledTimes(4)
    expect(await list()).toMatchObject([{ kind: 'video', status: 'done' }])
    expect(useFinishedVideo.getState().artwork).toMatchObject({ kind: 'video', status: 'done' })
  })

  it('goes on past the usual half hour, but less often', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    fetchServer.mockImplementation(async (path: string) =>
      Response.json(path.endsWith('/check') ? { done: false } : { started: true }),
    )
    await start('video')
    await vi.advanceTimersByTimeAsync(31 * 60_000)
    expect(only().phase).toBe('working')
    const checks = fetchServer.mock.calls.length
    await vi.advanceTimersByTimeAsync(10 * 60_000)
    expect(fetchServer.mock.calls.length - checks).toBeLessThanOrEqual(11)
    fetchServer.mockImplementation(async () => clip())
    await vi.advanceTimersByTimeAsync(61_000)
    await phase(undefined)
    expect(await list()).toMatchObject([{ status: 'done' }])
  })

  it('explains a video whose result expired', async () => {
    const begin = async (mode: 'system' | 'custom') => {
      const input = { dreamId: dream.id, kind: 'video', mode, withCharacter: false, withKey: true } as const
      return { ...(await gateway().artworks.begin(input)), operation: 'operations/1' }
    }
    fetchServer.mockRejectedValue(new RequestError(410, VIDEO_EXPIRED))
    resumeVideo(await begin('system'))
    await phase('failed')
    expect(only().message).toBe(VIDEO_EXPIRED)
    useGenerations.setState({}, true)

    useAiKey.setState({ key: 'k' })
    callAi.mockRejectedValue(new RequestError(404, '這把金鑰不能使用目前的模型'))
    resumeVideo(await begin('custom'))
    await phase('failed')
    expect(only().message).toBe(VIDEO_EXPIRED)
  })

  it('uses the own project and checks a video with the model it began with', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = await gateway().users.update({ ai_mode: 'custom', custom_gcp_project_id: 'my-project' })
    useSession.getState().patchUser(user)
    const model = 'gemini-omni-1.2-flash'
    const setting = { id: 'video', model, options: { seconds: '4', resolution: '720p', ratio: '16:9' }, updated_at: '' } as const
    await app.store.commit([save('settings', setting)])
    const content = [{ type: 'video', data: btoa('clip'), mime_type: 'video/mp4' }]
    callAi
      .mockResolvedValueOnce(Response.json({ id: 'v1_abc', status: 'in_progress' }))
      .mockResolvedValueOnce(Response.json({ status: 'completed', steps: [{ type: 'model_output', content }] }))
    await start('video')
    await waitFor(() => expect(hasWorkAtRisk()).toBe(false))
    await app.store.commit([save('settings', { ...setting, model: 'veo-3.1-generate-001' })])
    await vi.advanceTimersByTimeAsync(11_000)
    await phase(undefined)
    expect(callAi.mock.calls.map(([call]) => call)).toMatchObject([
      { model, body: { background: true } },
      { model, url: expect.stringMatching(/\/interactions\/v1_abc$/) },
    ])
    expect(await list()).toMatchObject([{ status: 'done', operation: 'v1_abc' }])
  })

  it('films with an API key without asking for the project permission', async () => {
    useSession.getState().patchUser(await gateway().users.update({ ai_mode: 'custom' }))
    useAiKey.setState({ key: 'k' })
    callAi.mockResolvedValue(Response.json({ id: 'v1_abc', status: 'in_progress' }))
    await start('video')
    await waitFor(() => expect(hasWorkAtRisk()).toBe(false))
    expect(authorize).toHaveBeenCalledWith('drive')
    expect(callAi.mock.calls[0][0]).toMatchObject({
      url: 'https://generativelanguage.googleapis.com/v1beta/interactions',
      body: { model: 'gemini-omni-1.2-flash' },
    })
  })

  it('goes on with a video after a reload, once', async () => {
    fetchServer.mockImplementation(async () => clip())
    const begun = await gateway().artworks.begin({ dreamId: dream.id, kind: 'video', mode: 'system', withCharacter: false })
    resumeVideo(begun)
    expect(fetchServer).not.toHaveBeenCalled()
    const started = { ...begun, operation: 'started' }
    resumeVideo(started)
    resumeVideo(started)
    await waitFor(async () => expect(await list()).toMatchObject([{ status: 'done' }]))
    expect(fetchServer).toHaveBeenCalledTimes(1)
  })
})
