import { act, renderHook } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { useSession } from '../../../stores/session'
import { createLocalApp } from '../../../test/local-app'
import { useAvatarUpload } from '../use-profile-editor'

const { uploadMedia } = vi.hoisted(() => ({ uploadMedia: vi.fn(async () => 'drive://face') }))
vi.mock('../../../app/drive-files', () => ({ uploadMedia }))
vi.mock('../../../app/google-access', () => ({
  authorize: async () => {},
  driveScope: 'drive',
  prepareGoogle: async () => {},
}))
vi.mock('../avatar-image', () => ({ shrinkAvatar: async (file: File) => file }))

it('marks the uploaded picture as the avatar of its owner', async () => {
  const user = await createLocalApp().signIn('ann')
  const { result } = renderHook(() => useAvatarUpload(user.id))
  const file = new File(['x'], 'face.webp', { type: 'image/webp' })
  await act(() => result.current.run(file))
  expect(uploadMedia).toHaveBeenCalledWith(file, '夢貘-大頭照.webp', { properties: { dreamerAvatar: user.id } })
  expect(useSession.getState().user?.avatar_url).toBe('drive://face')
})
