import { useState } from 'react'
import { messageOf } from '../../shared/errors'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { Row } from '../../shared/ui/Row'
import { signInProviders } from '../auth/sign-in-providers'
import { RowNote } from './RowNote'
import { SheetRow } from './SheetRow'
import { useAccountDeletion, useDataDownload, useIdentities, useSignOutEverywhere } from './use-account'

export function SignInMethods() {
  const { data: identities, error, reload } = useIdentities()

  if (error) return <Row icon="login" label="登入方式" hint={messageOf(error)} value="重試" onClick={reload} />
  if (!identities) return <Row icon="login" label="登入方式" />
  return identities.map(({ id, provider, email }) => (
    <Row
      key={id}
      icon="login"
      label="登入方式"
      hint={email ?? undefined}
      value={signInProviders.find((entry) => entry.id === provider)?.name ?? provider}
    />
  ))
}

export function SignedInDevices() {
  const { run, busy, error } = useSignOutEverywhere()

  return (
    <SheetRow icon="devices" label="登入的裝置">
      <p>手機遺失或用過別人的電腦時，可以讓所有裝置都登出，包括這一台。</p>
      <ErrorText>{error}</ErrorText>
      <DreamButton type="button" loading={busy} onClick={run}>
        登出所有裝置
      </DreamButton>
    </SheetRow>
  )
}

export function DataDownload() {
  const { run, busy, error } = useDataDownload()

  return (
    <>
      <Row
        icon="download"
        label="下載我的資料"
        hint="一個 JSON 檔，不含雲端硬碟裡的圖片和影片"
        busy={busy}
        onClick={run}
      />
      <RowNote warn>{error}</RowNote>
    </>
  )
}

export function AccountDeletion({ handle }: { handle: string }) {
  const [deleting, setDeleting] = useState(false)
  const close = () => setDeleting(false)

  return (
    <>
      <Row icon="trash" label="刪除帳號" tone="warn" onClick={() => setDeleting(true)} />
      <Dialog open={deleting} onClose={close} title="刪除帳號" role="alertdialog">
        <DeletionForm handle={handle} onCancel={close} />
      </Dialog>
    </>
  )
}

export const DriveDeletion = () => (
  <SheetRow icon="trash" label="刪除資料">
    <p>要全部刪除，請到你的 Google 雲端硬碟，刪除試算表「夢貘日記」和存放作品的資料夾。</p>
  </SheetRow>
)

function DeletionForm({ handle, onCancel }: { handle: string; onCancel: () => void }) {
  const deletion = useAccountDeletion(handle)

  return (
    <form
      className="grid gap-6 pb-6"
      onSubmit={(event) => {
        event.preventDefault()
        if (deletion.isConfirmed) void deletion.deleteAccount()
      }}
    >
      <p>你的帳號、夢境、留言、類別和編輯紀錄會永久刪除，無法復原。</p>
      <p className="text-small text-fore-dim">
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
