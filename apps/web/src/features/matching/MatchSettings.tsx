import type { MatchProfile } from '@dreamer/core'
import { useState } from 'react'
import { Dialog, DreamButton, DreamLink } from '../../shared/ui/motion'
import { LoadError } from '../../shared/ui/Notice'
import { Skeleton } from '../../shared/ui/Skeleton'
import { matchesAddress } from '../messages/addresses'
import { Confirm } from '../messages/DialogParts'
import { SettingsSection } from '../settings/SettingsSection'
import { MatchForm } from './MatchForm'
import { leaveMatching, useMatchProfile } from './use-matching'

export function MatchSettings() {
  const { data: profile, error, reload } = useMatchProfile()

  return (
    <SettingsSection title="夢友">
      {profile === undefined && (error ? <LoadError error={error} onRetry={reload} /> : <Skeleton className="h-11" />)}
      {profile === null && (
        <>
          <p className="text-sm text-fore-dim">還沒加入。加入後，公開的夢會用來找和你相像的人。</p>
          <DreamLink to={matchesAddress()} variant="ghost" className="md:justify-self-start">
            看看夢友
          </DreamLink>
        </>
      )}
      {profile && (
        <>
          <p className="text-sm text-fore-dim">你已加入。公開的夢會用來找和你相像的人。</p>
          <MatchProfileButtons profile={profile} />
        </>
      )}
    </SettingsSection>
  )
}

export function MatchProfileButtons({ profile }: { profile: MatchProfile }) {
  const [step, setStep] = useState<'change' | 'leave' | null>(null)
  const close = () => setStep(null)

  return (
    <div className="actions md:justify-start">
      <DreamButton type="button" variant="ghost" size="sm" onClick={() => setStep('change')}>
        更改條件
      </DreamButton>
      <DreamButton type="button" variant="quiet" size="sm" onClick={() => setStep('leave')}>
        離開夢友
      </DreamButton>
      <Dialog open={step === 'change'} onClose={close} title="更改條件">
        <MatchForm profile={profile} action="儲存" onSaved={close} />
      </Dialog>
      <Dialog open={step === 'leave'} onClose={close} title="離開夢友" className="sm:max-w-sm">
        <Confirm
          text="你的配對資料、建議和還沒回應的邀請會立刻刪除。進行中的聊天會留著，直到結束。30 天內只能重新加入一次。"
          action="離開"
          onConfirm={async () => {
            await leaveMatching()
            close()
          }}
          onCancel={close}
        />
      </Dialog>
    </div>
  )
}
