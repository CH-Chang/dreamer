import type { DreamView } from '@dreamer/core'
import { useEffect, useState } from 'react'
import { isNative } from '../../platform/native'
import { canDraw } from '../../shared/engraving'
import { NoticeError } from '../../shared/errors'
import { Icon } from '../../shared/motifs'
import { saveFile } from '../../shared/save-file'
import { ChoiceGroup, type Choice } from '../../shared/ui/ChoiceGroup'
import { DreamPulse } from '../../shared/ui/DreamPulse'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText, LoadError } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { useSession } from '../../stores/session'
import { SheetRow } from '../settings/SheetRow'
import { drawCard, type CardShape } from './draw-card'

interface Props {
  dream: DreamView
  comicUrl: string | undefined
}

const shapes: Choice<CardShape>[] = [
  { value: 'postcard', label: '明信片', hint: '148 × 100 公釐，300 dpi，可以直接拿去印。' },
  { value: 'bookplate', label: '藏書票', hint: '80 × 120 公釐，300 dpi，印在貼紙上就能貼進書裡。' },
]

const unpainted = new NoticeError('畫不出這張圖，請重試')

export const PostcardRow = (props: Props) =>
  canDraw && (
    <SheetRow icon="image" label="把夢做成明信片">
      <Maker {...props} />
    </SheetRow>
  )

function Maker({ dream, comicUrl }: Props) {
  const owner = useSession(({ user }) => user?.name ?? '')
  const [shape, setShape] = useState<CardShape>('postcard')
  const [attempt, setAttempt] = useState(0)
  const [card, setCard] = useState<{ blob: Blob; src: string } | 'failed' | null>(null)
  const label = shapes.find(({ value }) => value === shape)!.label

  useEffect(() => {
    let src = ''
    let isLeft = false
    const painting = drawCard({ shape, dream, comicUrl, owner })
    painting.finished.then(
      (blob) => {
        if (isLeft) return
        src = URL.createObjectURL(blob)
        setCard({ blob, src })
      },
      () => isLeft || setCard('failed'),
    )
    return () => {
      isLeft = true
      painting.cancel()
      setCard(null)
      if (src) URL.revokeObjectURL(src)
    }
  }, [shape, dream, comicUrl, owner, attempt])

  const save = useAction(async (blob: Blob) => {
    const name = `夢貘-${label}-${dream.date}.png`
    if (isNative) await import('../../platform/native/share').then(({ sharePicture }) => sharePicture(name, blob))
    else saveFile(new File([blob], name, { type: blob.type }))
  })

  return (
    <>
      <ChoiceGroup label="樣式" value={shape} choices={shapes} onChange={setShape} />
      <div className="grid h-[44dvh] place-items-center">
        {card === 'failed' ? (
          <LoadError error={unpainted} onRetry={() => setAttempt((count) => count + 1)} />
        ) : card ? (
          <img src={card.src} alt={`${label}：${dream.title || '無標題'}`} className="max-h-[44dvh] max-w-full border border-line" />
        ) : (
          <DreamPulse text="正在畫" />
        )}
      </div>
      <DreamButton
        type="button"
        disabled={!card || card === 'failed'}
        loading={save.busy}
        onClick={() => card && card !== 'failed' && save.run(card.blob)}
        icon={<Icon name={isNative ? 'share' : 'download'} />}
      >
        {isNative ? '分享' : '下載'}
      </DreamButton>
      <ErrorText>{save.error}</ErrorText>
      <p className="text-small text-fore-dim">圖片在你的裝置上畫好，不會上傳。</p>
    </>
  )
}
