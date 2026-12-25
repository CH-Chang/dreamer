import { useState } from 'react'
import { defaultChoice, saveFirstChoice } from '../../app/drive-folder'
import { Icon } from '../../shared/motifs'
import { Dialog, DreamButton, IconButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useStoragePlace } from '../../stores/storage-place'
import { FolderForm } from './FolderForm'
import { LayoutChoice } from './LayoutChoice'
import { StorageFacts } from './StorageFacts'
import { refreshFolders, useFolderAction, useFolders } from './use-folders'

// An account without a confirmed folder has not answered yet, on any device.
export default function StoragePlaceStep() {
  const { data: folders } = useFolders()
  const [isDone, setDone] = useState(false)
  const isUnanswered = folders?.every(({ chosenAt }) => !chosenAt) ?? false
  const name = folders?.[0]?.name ?? defaultChoice.name
  const [layout, setLayout] = useState(defaultChoice.layout)
  const { run, busy, error } = useFolderAction()

  const skip = () => {
    setDone(true)
    if (busy) return
    saveFirstChoice({ ...defaultChoice, name })
      .then(refreshFolders)
      .catch(() => undefined)
  }

  return (
    <>
      <Dialog open={!isDone && isUnanswered} onClose={skip} title="作品存在哪裡">
        <div className="grid gap-5 pb-5">
          <p>漫畫、影片和大頭照會存進這個資料夾，之後可以在設定裡更改。</p>
          <FolderForm
            label="資料夾名稱"
            initial={name}
            submitLabel="儲存"
            busy={busy}
            onSubmit={async (chosenName) => {
              if (await run(() => saveFirstChoice({ name: chosenName, layout }))) setDone(true)
            }}
            actions={
              <DreamButton type="button" variant="quiet" disabled={busy} onClick={skip}>
                使用預設
              </DreamButton>
            }
          >
            <LayoutChoice value={layout} onChange={setLayout} />
            <StorageFacts />
            <ErrorText>{error}</ErrorText>
          </FolderForm>
        </div>
      </Dialog>
      <ReplacedNotice />
    </>
  )
}

function ReplacedNotice() {
  const name = useStoragePlace((state) => state.replacedBy)

  return (
    <div role="status" className="safe-x safe-b pointer-events-none fixed inset-x-0 bottom-(--dock) z-40 flex justify-center">
      {name && (
        <div className="menu pointer-events-auto flex items-center gap-3 py-1 pl-5">
          找不到原本的資料夾，已建立新的「{name}」
          <IconButton label="關閉通知" onClick={() => useStoragePlace.setState({ replacedBy: null })}>
            <Icon name="close" />
          </IconButton>
        </div>
      )}
    </div>
  )
}
