import { isWaitingForVideo, type DreamView } from '@dreamer/core'
import { useState } from 'react'
import { localTime } from '../../shared/dates'
import { DreamPulse } from '../../shared/ui/DreamPulse'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import type { Generation } from '../../stores/generations'
import { stateOf, type State } from './progress-state'
import { kindNames, useGenerate, useUnfinishedActions, type Progress } from './use-artworks'

// By then most videos are done, so waiting on is a choice.
const PATIENCE_MS = 30 * 60_000

const describe = (state: State, name: string, generation: Generation | undefined) =>
  ({
    busy: generation?.phase === 'saving' ? `${name}完成了，正在存進你的 Google Drive` : `${name}製作中`,
    blocked: generation?.message ?? '',
    unsaved: `${name}完成了，但還沒存好。${generation?.message ?? ''}`,
    interrupted: `${name}可能正在其他分頁製作，或已經中斷`,
    failed: `${name}生成失敗。${generation?.message ?? ''}`,
  })[state]

export function UnfinishedArtworks({ items, dream }: { items: Progress[]; dream: DreamView }) {
  return (
    <ul aria-label="製作進度" className="w-full divide-y divide-line">
      {items.map((item) => (
        <UnfinishedArtwork key={item.artwork.id} {...item} dream={dream} />
      ))}
    </ul>
  )
}

function UnfinishedArtwork({ artwork, generation, dream }: Progress & { dream: DreamView }) {
  const { resume, abandon } = useUnfinishedActions()
  const generate = useGenerate(dream)
  const state = stateOf(artwork, generation)
  const text = describe(state, kindNames[artwork.kind], generation)
  const canResume = state === 'blocked' || state === 'unsaved'
  const [openedAt] = useState(Date.now)
  const isSlow = state === 'busy' && isWaitingForVideo(artwork) && openedAt - Date.parse(artwork.created_at) > PATIENCE_MS

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <div role="status" className="min-w-40 flex-1 text-[0.9375rem]">
        {state === 'busy' ? <DreamPulse text={text} /> : <p>{text}</p>}
        <time dateTime={artwork.created_at} className="text-label text-fore-faint">
          {localTime(artwork.created_at)}
        </time>
      </div>
      {canResume && (
        <DreamButton type="button" size="sm" variant="ghost" loading={resume.busy} onClick={() => resume.run(artwork.id)}>
          {state === 'blocked' ? '授權並繼續' : '重新儲存'}
        </DreamButton>
      )}
      {(canResume || isSlow || state === 'interrupted') && (
        <DreamButton
          type="button"
          size="sm"
          variant="quiet"
          loading={abandon.busy}
          onClick={() => abandon.run(artwork)}
        >
          放棄
        </DreamButton>
      )}
      {state === 'failed' && (
        <DreamButton
          type="button"
          size="sm"
          variant="ghost"
          loading={generate.busy}
          onClick={() => generate.run(artwork.kind)}
        >
          再試一次
        </DreamButton>
      )}
      <ErrorText>{resume.error ?? abandon.error ?? generate.error}</ErrorText>
    </li>
  )
}
