import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { forgetCodes, useSecurityStore } from './security-store'
import { renewCodes } from './use-security'

export function MissingCodesDialog({ open }: { open: boolean }) {
  const isCovered = useSecurityStore(({ question, codes }) => question !== null || codes !== null)
  const { run, busy, error } = useAction(renewCodes)

  return (
    <Dialog
      open={open && !isCovered}
      onClose={forgetCodes}
      title="備用碼還沒存好"
      role="alertdialog"
      className="sm:max-w-sm"
    >
      <div className="grid gap-5 pb-5">
        <p className="text-fore-dim">
          兩步驟驗證已經開啟，但你還沒看到新的備用碼。現在產生並存好，手機遺失時才登入得了。
        </p>
        <p className="text-small text-fore-dim">用驗證器 App 確認時，請等它換下一組數字。</p>
        <ErrorText>{error}</ErrorText>
        <div className="actions">
          <DreamButton type="button" variant="quiet" onClick={forgetCodes}>
            之後再說
          </DreamButton>
          <DreamButton type="button" loading={busy} onClick={run}>
            產生備用碼
          </DreamButton>
        </div>
      </div>
    </Dialog>
  )
}
