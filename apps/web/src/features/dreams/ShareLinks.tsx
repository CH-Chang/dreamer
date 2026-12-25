import type { DreamView } from '@dreamer/core'
import { useState } from 'react'
import { isNative } from '../../platform/native'
import { useAction } from '../../shared/use-action'
import { Icon } from '../../shared/motifs'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { dreamAddress, shareTargets, shareText } from './share'

export const ShareLinks = ({ dream }: { dream: DreamView }) =>
  isNative ? <NativeShare dream={dream} /> : <WebShare dream={dream} />

function NativeShare({ dream }: { dream: DreamView }) {
  const { run, busy, error } = useAction(async () => {
    const { shareLink } = await import('../../platform/native/share')
    await shareLink(shareText(dream), dreamAddress(dream.id))
  })

  return (
    <div>
      <DreamButton type="button" variant="quiet" size="sm" icon={<Icon name="share" />} loading={busy} onClick={run}>
        分享
      </DreamButton>
      <ErrorText>{error}</ErrorText>
    </div>
  )
}

function WebShare({ dream }: { dream: DreamView }) {
  const [message, setMessage] = useState('')

  const copy = () =>
    navigator.clipboard.writeText(`${shareText(dream)}\n${dreamAddress(dream.id)}`).then(
      () => setMessage('已複製連結'),
      () => setMessage('無法複製，請手動複製網址'),
    )

  return (
    <div className="-ml-2.5 flex flex-wrap items-center">
      <DreamButton type="button" variant="quiet" size="sm" icon={<Icon name="share" />} onClick={copy}>
        複製連結
      </DreamButton>
      {shareTargets(dream).map(({ name, href }) => (
        <DreamButton key={name} as="a" href={href} target="_blank" rel="noopener noreferrer" variant="quiet" size="sm">
          分享到 {name}
        </DreamButton>
      ))}
      <span role="status" className="text-label text-fore-dim">
        {message}
      </span>
    </div>
  )
}
