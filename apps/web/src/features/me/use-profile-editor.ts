import type { User, UserPatch } from '@dreamer/core'
import { useEffect, useState } from 'react'
import { uploadMedia } from '../../app/drive-files'
import { authorize, driveScope, prepareGoogle } from '../../app/google-access'
import { rememberMedia } from '../../shared/media/media-cache'
import { refreshResources } from '../../shared/resource'
import { useAction } from '../../shared/use-action'
import { gateway, useSession } from '../../stores/session'
import { useHandleField } from '../people/use-handle-field'
import { shrinkAvatar } from './avatar-image'

// Only the changed fields are taken back, so two updates at once cannot undo each other.
export async function updateUser(patch: UserPatch) {
  const user = await gateway().users.update(patch)
  const changed = Object.fromEntries(Object.keys(patch).map((name) => [name, user[name as keyof User]]))
  useSession.getState().patchUser({ ...changed, handle_changed_at: user.handle_changed_at })
  refreshResources('author/', 'dream/')
}

export function useProfileEditor(user: User, onSaved: () => void) {
  const [name, setName] = useState(user.name)
  const [bio, setBio] = useState(user.bio)
  const handleField = useHandleField(() => user.handle, user.handle)

  const { run, busy, error } = useAction(async () => {
    const wanted = { name: name.trim(), bio: bio.trim(), handle: handleField.handle }
    const patch = Object.fromEntries(
      Object.entries(wanted).filter(([field, value]) => user[field as keyof typeof wanted] !== value),
    )
    if (Object.keys(patch).length) await updateUser(patch)
    onSaved()
  })

  return {
    name,
    setName,
    bio,
    setBio,
    handleField,
    isDirty: name.trim() !== user.name || bio.trim() !== user.bio || handleField.handle !== user.handle,
    canSave: name.trim() !== '' && ['current', 'free'].includes(handleField.availability),
    save: run,
    saving: busy,
    error,
  }
}

export function useAvatarUpload(userId: string) {
  useEffect(() => {
    prepareGoogle().catch(() => undefined)
  }, [])

  return useAction(async (file: File) => {
    await authorize(driveScope)
    const image = await shrinkAvatar(file)
    const url = await uploadMedia(image, `夢貘-大頭照.${image.type.split('/')[1]}`, {
      properties: { dreamerAvatar: userId },
    })
    rememberMedia(url, image)
    await updateUser({ avatar_url: url })
  })
}
