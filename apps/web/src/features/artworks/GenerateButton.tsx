import type { ArtworkKind, DreamView, Usage } from '@dreamer/core'
import { useState } from 'react'
import { messageOf } from '../../shared/errors'
import { Icon } from '../../shared/motifs'
import { Dialog, DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { needsAiGuide } from '../../stores/ai-guide'
import { useSession } from '../../stores/session'
import { useGenerate, useUsage } from './use-artworks'

interface Choice {
  kind: ArtworkKind
  label: string
  hint: string
  variant: 'primary' | 'ghost'
}

const choices: Choice[] = [
  { kind: 'comic', label: '生成漫畫', hint: '約一分鐘，完成前請不要關閉網頁', variant: 'primary' },
  { kind: 'video', label: '生成影片', hint: '約數分鐘，可以稍後再回來看', variant: 'ghost' },
]

export function GenerateButton({ dream }: { dream: DreamView }) {
  const [open, setOpen] = useState(false)
  const isCustom = useSession((state) => state.user?.ai_mode === 'custom')
  const generate = useGenerate(dream)

  const start = async (kind: ArtworkKind) => {
    if (needsAiGuide()) return
    if (await generate.run(kind)) setOpen(false)
  }

  return (
    <>
      <DreamButton type="button" icon={<Icon name="comic" />} className="w-full" onClick={() => setOpen(true)}>
        生成
      </DreamButton>
      <Dialog open={open} onClose={() => setOpen(false)} title="把夢變成作品">
        <p className="mb-6 text-fore-dim">作品會存進你的 Google Drive，第一次會請你授權。</p>
        <ul className="space-y-6 pb-2">
          {choices.map(({ kind, label, hint, variant }) => (
            <li key={kind} className="space-y-1.5">
              {isCustom ? (
                <DreamButton
                  type="button"
                  variant={variant}
                  className="w-full"
                  loading={generate.busy}
                  onClick={() => start(kind)}
                >
                  {label}
                </DreamButton>
              ) : (
                <QuotaButton kind={kind} label={label} variant={variant} busy={generate.busy} onStart={start} />
              )}
              <p className="text-small text-fore-dim">{hint}</p>
            </li>
          ))}
        </ul>
        <ErrorText>{generate.error}</ErrorText>
      </Dialog>
    </>
  )
}

function quotaText({ daily, monthly, daily_limit, monthly_limit }: Usage) {
  const today = Math.max(0, daily_limit - daily)
  const month = Math.max(0, monthly_limit - monthly)
  const left = `今日還有 ${today} 次，本月還有 ${month} 次`
  if (!daily_limit || !monthly_limit) return `${left}，目前沒有開放`
  if (!month) return `${left}，下個月再來`
  return today ? left : `${left}，明天再來`
}

interface QuotaButtonProps extends Omit<Choice, 'hint'> {
  busy: boolean
  onStart: (kind: ArtworkKind) => void
}

function QuotaButton({ kind, label, variant, busy, onStart }: QuotaButtonProps) {
  const { data: usage, error } = useUsage(kind)
  const isSpent = usage && (usage.daily >= usage.daily_limit || usage.monthly >= usage.monthly_limit)

  return (
    <>
      <DreamButton
        type="button"
        variant={variant}
        className="w-full"
        loading={busy}
        disabled={isSpent}
        onClick={() => onStart(kind)}
      >
        {label}
      </DreamButton>
      <p className="text-small text-fore-dim">
        {usage ? quotaText(usage) : error ? messageOf(error) : '正在查詢剩餘次數'}
      </p>
    </>
  )
}
