import type { DreamView } from '@dreamer/core'
import { useState } from 'react'
import { isNative } from '../../platform/native'
import { Icon } from '../../shared/motifs'
import { ErrorText } from '../../shared/ui/Notice'
import { Row, Rows } from '../../shared/ui/Row'
import { useAction } from '../../shared/use-action'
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
      <Rows>
        <Row icon="share" label="分享" busy={busy} onClick={run} />
      </Rows>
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
    <div>
      <Rows>
        <Row icon="copy" label="複製連結" onClick={copy} />
        {shareTargets(dream).map(({ name, href }) => (
          <li key={name}>
            <a href={href} target="_blank" rel="noopener noreferrer" className="row">
              <Icon name="share" />
              <span className="row-text">分享到 {name}</span>
            </a>
          </li>
        ))}
      </Rows>
      <p role="status" className="mt-2 text-small text-fore-dim">
        {message}
      </p>
    </div>
  )
}
