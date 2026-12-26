import { MAX_PASSKEYS, RECOVERY_CODE_COUNT, type SecurityView } from '@dreamer/core'
import { useEffect, useState } from 'react'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText, LoadError } from '../../shared/ui/Notice'
import { Skeleton } from '../../shared/ui/Skeleton'
import { useAction } from '../../shared/use-action'
import { Confirm } from '../messages/DialogParts'
import { AuthenticatorSetup } from './AuthenticatorSetup'
import { ConfirmDialog } from './ConfirmDialog'
import { PasskeyList } from './PasskeyList'
import { MissingCodesDialog } from './MissingCodesDialog'
import { RecoveryCodesDialog } from './RecoveryCodesDialog'
import { useSecurityStore } from './security-store'
import { SecurityRow } from './SecurityRow'
import {
  addPasskey,
  beginTotp,
  removeTotp,
  renewCodes,
  switchTwoStep,
  usePasskeysAvailable,
  useSecurity,
  type TotpSetup,
} from './use-security'

const FEW_CODES = 3

export function AccountSecurity() {
  const { data: security, error, reload } = useSecurity()

  useEffect(() => {
    window.addEventListener('online', reload)
    return () => window.removeEventListener('online', reload)
  }, [reload])

  return (
    <>
      {security && <Methods security={security} />}
      {!security && (error ? <LoadError error={error} onRetry={reload} /> : <Skeleton className="mb-5 h-64" />)}
      <ConfirmDialog />
      <RecoveryCodesDialog />
    </>
  )
}

const confirmations = {
  off: {
    title: '關閉兩步驟驗證',
    text: '之後只要有你的 Google 帳號就能登入，備用碼也會失效。',
    action: '確定關閉',
    change: () => switchTwoStep(false),
  },
  totp: { title: '移除驗證器 App', text: '之後不能再用驗證器 App 的數字登入。', action: '移除', change: removeTotp },
  codes: {
    title: '重新產生備用碼',
    text: '舊的備用碼會立刻失效，請換成新的。',
    action: '重新產生',
    change: renewCodes,
  },
}

function Methods({ security }: { security: SecurityView }) {
  const { twoStep, totp, passkeys, recoveryCodesLeft } = security
  const [setup, setSetup] = useState<TotpSetup | null>(null)
  const [asked, setAsked] = useState<keyof typeof confirmations | null>(null)
  const isMissingCodes = useSecurityStore(({ unseen }) => unseen) && twoStep
  const canUsePasskeys = usePasskeysAvailable()
  const totpSetup = useAction(async () => setSetup((await beginTotp()) ?? null))
  const twoStepOn = useAction(() => switchTwoStep(true))
  const newPasskey = useAction(addPasskey)
  const hasMethod = totp || passkeys.length > 0
  const isLastMethod = twoStep && Number(totp) + passkeys.length === 1
  const close = () => setAsked(null)
  const question = asked && confirmations[asked]

  if (isMissingCodes && (setup || asked)) {
    setSetup(null)
    close()
  }

  return (
    <>
      <SecurityRow icon="shield" title="兩步驟驗證" state={twoStep ? '已開啟' : '未開啟'} active={twoStep}>
        <p className="text-sm text-fore-dim">
          {twoStep
            ? '用 Google 登入後，還要用下面其中一種方式確認是你。'
            : '別人就算拿到你的 Google 帳號，也進不了你的夢貘。開啟時，其他裝置會登出。'}
        </p>
        {twoStep ? (
          <RowButton onClick={() => setAsked('off')}>關閉兩步驟驗證</RowButton>
        ) : (
          <DreamButton
            type="button"
            loading={hasMethod ? twoStepOn.busy : totpSetup.busy}
            onClick={hasMethod ? twoStepOn.run : totpSetup.run}
            className="md:justify-self-start"
          >
            開啟兩步驟驗證
          </DreamButton>
        )}
        <ErrorText>{twoStepOn.error}</ErrorText>
      </SecurityRow>
      <SecurityRow icon="phone" title="驗證器 App" state={totp ? '已設定' : '未設定'} active={totp}>
        <p className="text-sm text-fore-dim">
          {totp ? '登入時輸入 App 顯示的六位數字。' : '每 30 秒換一組數字，沒有網路也能用。設定後會開啟兩步驟驗證。'}
        </p>
        {totp ? (
          <RowButton onClick={() => setAsked('totp')}>移除驗證器 App</RowButton>
        ) : (
          <RowButton loading={totpSetup.busy} onClick={totpSetup.run}>
            設定驗證器 App
          </RowButton>
        )}
        <ErrorText>{totpSetup.error}</ErrorText>
      </SecurityRow>
      <SecurityRow
        icon="key"
        title="通行密鑰"
        state={passkeys.length ? `${passkeys.length} 個` : '未設定'}
        active={passkeys.length > 0}
      >
        <p className="text-sm text-fore-dim">用指紋、臉或螢幕鎖登入，不必再經過 Google。</p>
        {passkeys.length > 0 && <PasskeyList passkeys={passkeys} endsTwoStep={isLastMethod} />}
        {!canUsePasskeys && <p className="text-label text-fore-dim">這台裝置不能新增通行密鑰。</p>}
        {canUsePasskeys && passkeys.length < MAX_PASSKEYS && (
          <RowButton loading={newPasskey.busy} onClick={newPasskey.run}>
            新增通行密鑰
          </RowButton>
        )}
        <ErrorText>{newPasskey.error}</ErrorText>
      </SecurityRow>
      {twoStep && (
        <SecurityRow
          icon="codes"
          title="備用碼"
          state={`剩 ${recoveryCodesLeft} 組`}
          active={recoveryCodesLeft > FEW_CODES}
        >
          <p className="text-sm text-fore-dim">
            {recoveryCodesLeft > FEW_CODES
              ? '其他方式都不能用時，用一組備用碼登入。'
              : `快用完了，請重新產生 ${RECOVERY_CODE_COUNT} 組並存好。`}
          </p>
          <RowButton onClick={() => setAsked('codes')}>重新產生備用碼</RowButton>
        </SecurityRow>
      )}

      <Dialog open={question !== null} onClose={close} title={question?.title} className="sm:max-w-sm">
        {question && (
          <Confirm
            text={
              asked === 'totp' && isLastMethod
                ? '這是最後一種驗證方式。移除後，兩步驟驗證會一起關閉，備用碼也會失效。'
                : question.text
            }
            action={question.action}
            onConfirm={async () => {
              await question.change()
              close()
            }}
            onCancel={close}
          />
        )}
      </Dialog>
      <Dialog open={setup !== null} onClose={() => setSetup(null)} title="設定驗證器 App" className="sm:max-w-md">
        {setup && <AuthenticatorSetup setup={setup} onClose={() => setSetup(null)} />}
      </Dialog>
      <MissingCodesDialog open={isMissingCodes} />
    </>
  )
}

interface RowButtonProps {
  loading?: boolean
  onClick: () => void
  children: string
}

const RowButton = (props: RowButtonProps) => (
  <DreamButton type="button" variant="ghost" size="sm" className="md:justify-self-start" {...props} />
)
