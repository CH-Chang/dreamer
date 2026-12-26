import { useEffect, useState } from 'react'
import { changeFolder, defaultChoice, startNewFolder, switchFolder, type MediaFolder } from '../../app/drive-folder'
import { authorize, driveScope, prepareGoogle } from '../../app/google-access'
import { AccessRequiredError } from '../../shared/errors'
import { Icon } from '../../shared/motifs'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText, LoadError } from '../../shared/ui/Notice'
import { Spinner } from '../../shared/ui/Spinner'
import { useAction } from '../../shared/use-action'
import { useStoragePlace } from '../../stores/storage-place'
import { SettingsSection } from '../settings/SettingsSection'
import { FolderForm } from './FolderForm'
import { LayoutChoice } from './LayoutChoice'
import { StorageFacts } from './StorageFacts'
import { useFolderAction, useFolders } from './use-folders'

export function StoragePlace() {
  const isGranted = useStoragePlace((state) => state.isGranted)
  const { data: folders, error, reload } = useFolders()
  const connection = useAction(async () => {
    await authorize(driveScope)
    reload()
  })

  useEffect(() => {
    prepareGoogle().catch(() => undefined)
  }, [])

  return (
    <SettingsSection title="儲存位置">
      {!isGranted || error instanceof AccessRequiredError ? (
        <>
          <p className="text-sm text-fore-dim">連接 Google Drive 後，可以查看和更改存放作品的資料夾。</p>
          <DreamButton
            type="button"
            variant="ghost"
            loading={connection.busy}
            onClick={connection.run}
            className="md:justify-self-start"
          >
            連接 Google Drive
          </DreamButton>
          <ErrorText>{connection.error}</ErrorText>
        </>
      ) : folders ? (
        <CurrentFolder folders={folders} />
      ) : error ? (
        <LoadError error={error} onRetry={reload} />
      ) : (
        <Spinner />
      )}
      <StorageFacts />
    </SettingsSection>
  )
}

function CurrentFolder({ folders }: { folders: MediaFolder[] }) {
  const [newest] = folders
  const current = newest?.trashed ? undefined : newest
  const [open, setOpen] = useState<'rename' | 'change' | null>(null)
  const { run, busy, error, clearError } = useFolderAction()

  const show = (dialog: typeof open) => {
    clearError()
    setOpen(dialog)
  }
  const apply = async (change: () => Promise<unknown>) => {
    if (await run(change)) setOpen(null)
  }

  return (
    <>
      {current ? (
        <>
          <div>
            <p className="wrap-anywhere">{current.name}</p>
            <DreamButton
              as="a"
              href={current.link}
              target="_blank"
              rel="noopener noreferrer"
              variant="quiet"
              icon={<Icon name="open" />}
              className="-ml-2.5"
            >
              在雲端硬碟開啟
            </DreamButton>
          </div>
          <LayoutChoice
            value={current.layout}
            disabled={busy}
            onChange={(layout) => apply(() => changeFolder(current.id, { layout }))}
          />
        </>
      ) : (
        <p>
          {newest
            ? `「${newest.name}」在雲端硬碟的垃圾桶裡。還原它就能繼續使用，否則下次存作品時會建立新的資料夾。`
            : `還沒有資料夾，第一次存作品時會建立「${defaultChoice.name}」。`}
        </p>
      )}
      <div className="actions md:justify-start">
        {current && (
          <DreamButton type="button" variant="ghost" onClick={() => show('rename')}>
            重新命名
          </DreamButton>
        )}
        <DreamButton type="button" variant="ghost" onClick={() => show('change')}>
          更換資料夾
        </DreamButton>
      </div>
      {!open && <ErrorText>{error}</ErrorText>}
      <Dialog open={open === 'rename'} onClose={() => setOpen(null)} title="重新命名資料夾">
        <div className="grid gap-4 pb-5">
          <FolderForm
            label="資料夾名稱"
            initial={current?.name ?? ''}
            submitLabel="儲存"
            busy={busy}
            onSubmit={(name) => apply(() => changeFolder(current!.id, { name }))}
          >
            <ErrorText>{error}</ErrorText>
          </FolderForm>
        </div>
      </Dialog>
      <Dialog open={open === 'change'} onClose={() => setOpen(null)} title="更換資料夾">
        <div className="grid gap-4 pb-5">
          <p className="text-sm text-fore-dim">新的作品會存到這裡。舊作品留在原本的資料夾，照樣看得到。</p>
          <ul className="grid gap-2 empty:hidden">
            {folders
              .filter((folder) => folder !== newest && !folder.trashed)
              .map(({ id, name }) => (
                <li key={id}>
                  <DreamButton
                    type="button"
                    variant="ghost"
                    className="w-full wrap-anywhere"
                    disabled={busy}
                    onClick={() => apply(() => switchFolder(id))}
                  >
                    {name}
                  </DreamButton>
                </li>
              ))}
          </ul>
          <FolderForm
            label="新資料夾的名稱"
            initial=""
            submitLabel="建立並使用"
            busy={busy}
            onSubmit={(name) => apply(() => startNewFolder({ name, layout: newest?.layout ?? defaultChoice.layout }))}
          >
            <ErrorText>{error}</ErrorText>
          </FolderForm>
        </div>
      </Dialog>
    </>
  )
}
