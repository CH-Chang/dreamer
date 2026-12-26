import { useEffect, useState } from 'react'
import { isNative } from '../../platform/native'
import { Icon } from '../../shared/motifs'
import { saveFile } from '../../shared/save-file'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { CopyButton } from './CopyButton'
import { forgetCodes, useSecurityStore } from './security-store'

export function RecoveryCodesDialog() {
  const codes = useSecurityStore((state) => state.codes)
  const [leaving, setLeaving] = useState(false)
  const close = () => {
    setLeaving(false)
    forgetCodes()
  }

  return (
    <Dialog
      open={codes !== null}
      onClose={() => setLeaving(true)}
      title="存好備用碼"
      role="alertdialog"
      className="sm:max-w-md"
    >
      {codes && <Codes codes={codes} leaving={leaving} onClose={close} />}
    </Dialog>
  )
}

interface CodesProps {
  codes: string[]
  leaving: boolean
  onClose: () => void
}

function Codes({ codes, leaving, onClose }: CodesProps) {
  const text = codes.join('\n')
  const save = useAction(async () => {
    const content = `夢貘的備用碼，每一組只能用一次。\n\n${text}\n`
    // A shared file would stay in the cache of the app.
    if (isNative) await import('../../platform/native/share').then(({ shareText }) => shareText(content))
    else saveFile(new File([content], '夢貘備用碼.txt', { type: 'text/plain' }))
  })

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  return (
    <div className="grid gap-5 pb-5">
      <p className="text-fore-dim">
        手機遺失或換手機時，用其中一組就能登入，每一組只能用一次。它們只會顯示這一次，請存在手機以外的地方。
      </p>
      <ul
        aria-label="備用碼"
        className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-control border border-line px-4 py-4 text-center text-[0.9375rem] tracking-wide tabular-nums select-text"
      >
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3">
        <CopyButton text={text} label="複製" />
        <DreamButton
          type="button"
          variant="ghost"
          size="sm"
          loading={save.busy}
          onClick={save.run}
          icon={<Icon name={isNative ? 'share' : 'download'} />}
        >
          {isNative ? '分享' : '下載'}
        </DreamButton>
      </div>
      <ErrorText>{save.error}</ErrorText>
      {leaving && (
        <p role="alert" className="text-sm text-warn">
          關閉後就看不到這些備用碼了。之後可以在帳號安全重新產生。
        </p>
      )}
      <div className="actions">
        {leaving && (
          <DreamButton type="button" variant="quiet" onClick={onClose}>
            不存，直接關閉
          </DreamButton>
        )}
        <DreamButton type="button" onClick={onClose}>
          我已經存好
        </DreamButton>
      </div>
    </div>
  )
}
