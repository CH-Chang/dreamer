import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { prepareFile, prepareRecording } from '../prepare-file'

const { shrinkImage } = vi.hoisted(() => ({
  shrinkImage: vi.fn(async (_file: Blob, _side: number, type: string) => ({
    blob: new Blob(['small'], { type }),
    width: 2560,
    height: 1440,
  })),
}))
vi.mock('../../../shared/media/shrink-image', () => ({ shrinkImage }))

const sized = (name: string, type: string, size: number) =>
  Object.defineProperty(new File(['x'], name, { type }), 'size', { value: size })

beforeEach(() => {
  shrinkImage.mockClear()
  vi.spyOn(HTMLMediaElement.prototype, 'src', 'set').mockImplementation(function (this: HTMLMediaElement) {
    Object.defineProperty(this, 'duration', { value: 12.4 })
    queueMicrotask(() => this.dispatchEvent(new Event('loadedmetadata')))
  })
})

afterEach(() => vi.restoreAllMocks())

it.each([
  ['image/jpeg', 'photo.jpg'],
  ['image/png', 'photo.webp'],
])('writes %s anew, which drops its location', async (type, name) => {
  const prepared = await prepareFile(new File(['x'], 'photo.heic', { type }))
  expect(shrinkImage).toHaveBeenCalledWith(expect.any(File), 2560, expect.any(String))
  expect(prepared).toMatchObject({ kind: 'image', name, width: 2560, height: 1440 })
})

it('gives audio a type the server knows, and its length', async () => {
  const { kind, blob, seconds } = await prepareFile(new File(['x'], 'song.m4a', { type: 'audio/x-m4a' }))
  expect({ kind, type: blob.type, seconds }).toEqual({ kind: 'audio', type: 'audio/mp4', seconds: 12 })
})

it.each([
  ['clip.mp4', 'video/mp4', 101, '影片不能超過 100 MB'],
  ['song.mp3', 'audio/mpeg', 26, '音訊不能超過 25 MB'],
])('refuses %s when it is too large', async (name, type, megabytes, message) => {
  await expect(prepareFile(sized(name, type, megabytes * 1024 ** 2))).rejects.toThrow(message)
})

it.each(['application/pdf', 'text/html', 'audio/flac', ''])('refuses files of type "%s"', async (type) => {
  await expect(prepareFile(new File(['x'], 'file', { type }))).rejects.toThrow('只能傳圖片、影片')
})

it('names a recording', () => {
  const recording = prepareRecording(new Blob(['x']), 'audio/mp4', 7)
  expect(recording).toMatchObject({ kind: 'audio', seconds: 7, name: expect.stringMatching(/^錄音 .+\.m4a$/) })
  expect(() => prepareRecording(new Blob([]), 'audio/mp4', 1)).toThrow('空的')
})
