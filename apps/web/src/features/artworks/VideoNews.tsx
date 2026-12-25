import type { ArtworkView } from '@dreamer/core'
import { AnimatePresence, motion as m } from 'framer-motion'
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Icon } from '../../shared/motifs'
import { DreamLink, IconButton } from '../../shared/ui/motion'
import { useFinishedVideo, useGenerations, type GenerationPhase } from '../../stores/generations'
import { useResumedVideos } from './use-artworks'

const news: Partial<Record<GenerationPhase | 'done', string>> = {
  done: '影片完成了',
  blocked: '影片需要你的授權才能繼續',
  unsaved: '影片完成了，但還沒存好',
  failed: '影片沒有完成',
}

function useNews() {
  const { pathname } = useLocation()
  const generations = useGenerations()
  const finished = useFinishedVideo((state) => state.artwork)
  const [seen, setSeen] = useState<string[]>([])

  const toItem = (artwork: ArtworkView, phase: GenerationPhase | 'done') => ({
    key: `${artwork.id} ${phase}`,
    address: `/dream/${artwork.dream_id}`,
    text: news[phase],
  })
  const items = Object.values(generations)
    .filter(({ artwork }) => artwork.kind === 'video')
    .map(({ artwork, phase }) => toItem(artwork, phase))
  if (finished) items.unshift(toItem(finished, 'done'))

  const item = items.find(({ key, text }) => text && !seen.includes(key))
  // The page of the dream tells it already.
  if (item?.address === pathname) setSeen([...seen, item.key])
  return { item, dismiss: () => item && setSeen([...seen, item.key]) }
}

export default function VideoNews() {
  useResumedVideos()
  const { item, dismiss } = useNews()

  return (
    <div role="status" className="safe-x safe-b pointer-events-none fixed inset-x-0 bottom-(--dock) z-40 flex justify-center">
      <AnimatePresence>
        {item && (
          <m.div
            key={item.key}
            initial={{ opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="menu pointer-events-auto flex items-center gap-2 py-1 pl-5 text-[0.9375rem]"
          >
            {item.text}
            <DreamLink to={item.address} variant="quiet" size="sm">
              去看看
            </DreamLink>
            <IconButton label="關閉通知" onClick={dismiss}>
              <Icon name="close" />
            </IconButton>
          </m.div>
        )}
      </AnimatePresence>
    </div>
  )
}
