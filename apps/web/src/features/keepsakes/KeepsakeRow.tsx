import type { DreamView } from '@dreamer/core'
import { useMemo } from 'react'
import { DreamButton } from '../../shared/ui/motion'
import { omenName } from '../matching/names'
import { SheetRow } from '../settings/SheetRow'
import type { KeepsakeKind } from './catalog'
import { keepsakeFor } from './keepsake'
import { useKeepsakeChoice } from './keepsake-setting'

const kindNames: Record<KeepsakeKind, string> = {
  book: '一本書',
  music: '一首曲子',
  poem: '一首詩',
  painting: '一幅畫',
  deed: '一件小事',
}

export function KeepsakeRow({ dream }: { dream: DreamView }) {
  const isOn = useKeepsakeChoice(({ choice }) => choice === 'on')
  const thing = useMemo(() => (isOn ? keepsakeFor(dream) : null), [isOn, dream])
  if (!thing) return null
  const { omen, kind, name, by, note, partner } = thing

  return (
    <SheetRow icon="spark" label="這個夢留下了一件東西">
      <div className="grid gap-2">
        <p className="text-small text-fore-dim">
          因為夢見了{omenName(omen)}，留下{kindNames[kind]}
        </p>
        <p className="text-title wrap-anywhere">{name}</p>
        {by && <p className="text-fore-dim">{by}</p>}
        <p className="mt-2">{note}</p>
      </div>
      {partner && (
        <div className="grid justify-items-start gap-2">
          <p className="text-small text-fore-dim">合作：{partner.name}。你購買時，夢貘可能得到分潤。</p>
          {/* The shop learns nothing about the dream. */}
          <DreamButton as="a" variant="ghost" href={partner.href} target="_blank" rel="noopener noreferrer sponsored">
            去看看
          </DreamButton>
        </div>
      )}
      <p className="text-small text-fore-dim">這是在你的裝置上挑的，夢的內容沒有為此送出。可以在設定關掉。</p>
    </SheetRow>
  )
}
