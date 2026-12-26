import { useState } from 'react'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText, LoadError } from '../../shared/ui/Notice'
import { Spinner } from '../../shared/ui/Spinner'
import { signInProviders } from '../auth/sign-in-providers'
import { SecurityRow } from '../security/SecurityRow'
import { SettingsSection } from './SettingsSection'
import { useAccountDeletion, useDataDownload, useIdentities, useSignOutEverywhere } from './use-account'

export function SignInMethods() {
  const { data: identities, error, reload } = useIdentities()

  return (
    <SecurityRow icon="login" title="登入方式">
      {!identities && (error ? <LoadError error={error} onRetry={reload} /> : <Spinner />)}
      <ul className="space-y-2">
        {identities?.map(({ id, provider, email }) => (
          <li key={id} className="text-[0.9375rem]">
            {signInProviders.find((entry) => entry.id === provider)?.name ?? provider}，已連結
            <span className="block text-label text-fore-dim wrap-anywhere">{email}</span>
          </li>
        ))}
      </ul>
    </SecurityRow>
  )
}

export function SignedInDevices() {
  const { run, busy, error } = useSignOutEverywhere()

  return (
    <SecurityRow icon="devices" title="登入的裝置">
      <p className="text-sm text-fore-dim">手機遺失或用過別人的電腦時，可以讓所有裝置都登出，包括這一台。</p>
      <DreamButton
        type="button"
        variant="ghost"
        size="sm"
        loading={busy}
        onClick={run}
        className="md:justify-self-start"
      >
        登出所有裝置
      </DreamButton>
      <ErrorText>{error}</ErrorText>
    </SecurityRow>
  )
}

export function DataDownload() {
  const { run, busy, error } = useDataDownload()

  return (
    <SettingsSection title="我的資料">
      <p className="text-sm text-fore-dim">一個 JSON 檔，裡面是你自己的紀錄。圖片和影片在你的 Google 雲端硬碟。</p>
      <DreamButton type="button" variant="ghost" loading={busy} onClick={run} className="md:justify-self-start">
        下載我的資料
      </DreamButton>
      <ErrorText>{error}</ErrorText>
    </SettingsSection>
  )
}

export function AccountDeletion({ handle }: { handle: string }) {
  const [deleting, setDeleting] = useState(false)
  const close = () => setDeleting(false)

  return (
    <SettingsSection title="刪除帳號">
      <p className="text-sm text-fore-dim">夢、留言、類別和編輯紀錄會一起刪除，找不回來。</p>
      <DreamButton
        type="button"
        variant="ghost"
        onClick={() => setDeleting(true)}
        className="md:justify-self-start text-warn"
      >
        刪除帳號
      </DreamButton>
      <Dialog open={deleting} onClose={close} title="刪除帳號" role="alertdialog">
        <DeletionForm handle={handle} onCancel={close} />
      </Dialog>
    </SettingsSection>
  )
}

export const DriveDeletion = () => (
  <SettingsSection title="刪除資料">
    <p className="text-sm text-fore-dim">
      要全部刪除，請到你的 Google 雲端硬碟，刪除試算表「夢貘日記」和存放作品的資料夾。
    </p>
  </SettingsSection>
)

function DeletionForm({ handle, onCancel }: { handle: string; onCancel: () => void }) {
  const deletion = useAccountDeletion(handle)

  return (
    <form
      className="space-y-5 pb-5"
      onSubmit={(event) => {
        event.preventDefault()
        if (deletion.isConfirmed) void deletion.deleteAccount()
      }}
    >
      <p>你的帳號、夢境、留言、類別和編輯紀錄會永久刪除，無法復原。</p>
      <p className="text-sm text-fore-dim">
        你 Google 雲端硬碟裡的檔案仍是你的，會留著。你用過的 AI 次數和個人上限也會留下，避免額度被重設。
      </p>
      <div>
        <label htmlFor="deletion-handle" className="field-label">
          輸入你的 ID「{handle}」確認
        </label>
        <input
          id="deletion-handle"
          value={deletion.typed}
          onChange={(event) => deletion.setTyped(event.target.value)}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          className="field"
        />
      </div>
      <ErrorText>{deletion.error}</ErrorText>
      <div className="actions">
        <DreamButton type="button" variant="quiet" onClick={onCancel} disabled={deletion.busy}>
          取消
        </DreamButton>
        <DreamButton variant="danger" loading={deletion.busy} disabled={!deletion.isConfirmed}>
          永久刪除
        </DreamButton>
      </div>
    </form>
  )
}
