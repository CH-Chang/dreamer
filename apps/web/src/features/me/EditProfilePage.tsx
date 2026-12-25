import { HANDLE_CHANGE_DAYS, MAX_BIO_LENGTH, type User } from '@dreamer/core'
import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { OmenAvatar } from '../../shared/motifs'
import { isComposing } from '../../shared/ui/isComposing'
import { DreamButton, DreamLink } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { UnsavedGuard } from '../../shared/ui/UnsavedGuard'
import { useCapabilities } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { HandleField } from '../people/HandleField'
import { useAvatarUpload, useProfileEditor } from './use-profile-editor'

export default function EditProfilePage() {
  const user = useSession((state) => state.user)
  return (
    user && (
      <div className="mx-auto max-w-md space-y-7">
        <h1 className="font-serif text-title">編輯個人檔案</h1>
        <AvatarPicker user={user} />
        <ProfileForm key={user.id} user={user} />
      </div>
    )
  )
}

function AvatarPicker({ user }: { user: User }) {
  const inputRef = useRef<HTMLInputElement>(null)
  const upload = useAvatarUpload(user.id)

  return (
    <div className="flex items-center gap-5">
      <OmenAvatar seed={user.handle} src={user.avatar_url} name={user.name} size={80} />
      <div className="min-w-0">
        <DreamButton
          type="button"
          variant="ghost"
          size="sm"
          loading={upload.busy}
          onClick={() => inputRef.current!.click()}
        >
          更換大頭照
        </DreamButton>
        <p className="mt-1.5 text-label text-fore-dim">照片會存進你的 Google 雲端硬碟。</p>
        <ErrorText>{upload.error}</ErrorText>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-label="選擇大頭照"
        hidden
        onChange={({ target }) => {
          const file = target.files?.[0]
          target.value = ''
          if (file) void upload.run(file)
        }}
      />
    </div>
  )
}

function ProfileForm({ user }: { user: User }) {
  const navigate = useNavigate()
  const editor = useProfileEditor(user, () => navigate('/me', { replace: true }))
  const { handles } = useCapabilities()

  return (
    <form
      className="space-y-6"
      onSubmit={(event) => {
        event.preventDefault()
        void editor.save()
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' && isComposing(event)) event.preventDefault()
      }}
    >
      <div>
        <label htmlFor="profile-name" className="field-label">
          名稱
        </label>
        <input
          id="profile-name"
          value={editor.name}
          onChange={(event) => editor.setName(event.target.value)}
          className="field"
        />
      </div>
      {handles && (
        <>
          <HandleField field={editor.handleField} />
          <p className="-mt-4 text-label text-fore-dim">
            ID 每 {HANDLE_CHANGE_DAYS} 天只能更改一次。更改後，舊的網址會失效。
          </p>
        </>
      )}
      <div>
        <label htmlFor="profile-bio" className="field-label">
          自我介紹
        </label>
        <textarea
          id="profile-bio"
          value={editor.bio}
          onChange={(event) => editor.setBio(event.target.value)}
          maxLength={MAX_BIO_LENGTH}
          rows={3}
          className="field resize-none"
        />
        <p className="mt-1.5 text-right text-label text-fore-dim tabular-nums">
          {editor.bio.length} / {MAX_BIO_LENGTH}
        </p>
      </div>
      <UnsavedGuard when={editor.isDirty} />
      <ErrorText>{editor.error}</ErrorText>
      <div className="flex justify-end gap-3">
        <DreamLink to="/me" variant="quiet" replace>
          取消
        </DreamLink>
        <DreamButton loading={editor.saving} disabled={!editor.canSave}>
          儲存
        </DreamButton>
      </div>
    </form>
  )
}
