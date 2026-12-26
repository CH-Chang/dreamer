import { HANDLE_CHANGE_DAYS, MAX_BIO_LENGTH, type User } from '@dreamer/core'
import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { OmenAvatar } from '../../shared/motifs'
import { FieldCount } from '../../shared/ui/FieldCount'
import { isComposing } from '../../shared/ui/isComposing'
import { DreamButton, DreamLink } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { PageHead } from '../../shared/ui/PageHead'
import { UnsavedGuard } from '../../shared/ui/UnsavedGuard'
import { useCapabilities } from '../../stores/connection'
import { useSession } from '../../stores/session'
import { HandleField } from '../people/HandleField'
import { BackToMe } from './BackToMe'
import { useAvatarUpload, useProfileEditor } from './use-profile-editor'

export default function EditProfilePage() {
  const user = useSession((state) => state.user)
  return (
    user && (
      <div className="page max-w-140">
        <PageHead title="編輯個人檔案" back={<BackToMe />} />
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
      <OmenAvatar seed={user.handle} src={user.avatar_url} name={user.name} size={72} />
      <div className="min-w-0">
        <DreamButton
          type="button"
          variant="quiet"
          className="-ml-2.5"
          loading={upload.busy}
          onClick={() => inputRef.current!.click()}
        >
          更換大頭照
        </DreamButton>
        <p className="text-small text-fore-dim">照片會存進你的 Google 雲端硬碟。</p>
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
          <p className="-mt-4 text-small text-fore-dim">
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
        <FieldCount length={editor.bio.length} max={MAX_BIO_LENGTH} />
      </div>
      <UnsavedGuard when={editor.isDirty} />
      <ErrorText>{editor.error}</ErrorText>
      <div className="actions">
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
