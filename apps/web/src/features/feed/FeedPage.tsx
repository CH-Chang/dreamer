import type { FeedItem } from '@dreamer/core'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Icon } from '../../shared/motifs'
import { Blank, sceneBus } from '../../shared/engraving'
import { DreamPulse } from '../../shared/ui/DreamPulse'
import { Dialog, DreamLink, IconButton } from '../../shared/ui/motion'
import { LoadError } from '../../shared/ui/Notice'
import { FeedSkeleton } from '../../shared/ui/Skeleton'
import { AdSlide } from '../ads/AdSlide'
import { TagChips } from '../categories/TagChips'
import { Comments } from '../comments/Comments'
import { coverOf } from '../public-dreams/public-dreams'
import './feed.css'
import { FeedSlide } from './FeedSlide'
import { useFeed } from './use-feed'

export type Sheet = 'comments' | 'text'

export default function FeedPage() {
  const [sheet, setSheet] = useState<{ kind: Sheet; dream: FeedItem } | null>(null)
  const [open, setOpen] = useState(false)
  const [muted, setMuted] = useState(true)
  const feed = useFeed(open)
  const { slides, index, loading, error, ended, loadMore } = feed
  const isLast = index === slides.length - 1

  const openSheet = useCallback((kind: Sheet, dream: FeedItem) => {
    setSheet({ kind, dream })
    setOpen(true)
  }, [])
  const toggleSound = useCallback(() => setMuted((value) => !value), [])

  useEffect(() => {
    if (index) sceneBus.pulse(window.innerWidth / 2, window.innerHeight * 0.78, 1.1)
  }, [index])

  return (
    <div className="feed-frame relative overflow-hidden">
      <h1 className="sr-only">大家的夢</h1>
      {feed.canClose && (
        <IconButton label="離開" onClick={feed.close} className="feed-close">
          <Icon name="back" />
        </IconButton>
      )}
      {slides.length > 0 ? (
        <>
          <div ref={feed.containerRef} onScroll={feed.onScroll} className="feed-pager">
            {slides.map((slide, position) => {
              const isNear = Math.abs(position - index) <= 1
              const isCurrent = position === index
              return 'ad' in slide ? (
                <section key={slide.id} aria-label={`廣告：${slide.ad.title}`} tabIndex={-1}>
                  {isNear && <AdSlide ad={slide.ad} isCurrent={isCurrent} />}
                </section>
              ) : (
                <section key={slide.id} aria-label={slide.title || '無標題'} tabIndex={-1}>
                  {isNear && (
                    <FeedSlide
                      dream={slide}
                      cover={coverOf(slide, feed.kind)}
                      isCurrent={isCurrent}
                      muted={muted}
                      onToggleSound={toggleSound}
                      onOpen={openSheet}
                    />
                  )}
                </section>
              )
            })}
          </div>
          <div className="feed-steps">
            <IconButton label="上一個夢" disabled={index === 0} onClick={() => feed.move(-1)}>
              <Icon name="up" />
            </IconButton>
            <IconButton label="下一個夢" disabled={isLast} onClick={() => feed.move(1)}>
              <Icon name="down" />
            </IconButton>
          </div>
        </>
      ) : (
        !error && (ended ? <NoDreams /> : <FeedSkeleton />)
      )}
      {error != null && (
        <Overlay full={!slides.length}>
          <LoadError error={error} onRetry={loadMore} />
        </Overlay>
      )}
      {slides.length > 0 && isLast && !error && (
        <Overlay>
          <p role="status" className="text-small text-fore-dim">
            {loading ? <DreamPulse text="載入更多" /> : ended && '今晚的夢到這裡'}
          </p>
        </Overlay>
      )}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={sheet?.kind === 'comments' ? '留言' : sheet?.dream.title || '無標題'}
        className="max-h-[70dvh]"
      >
        {sheet?.kind === 'comments' && <Comments dream={sheet.dream} />}
        {sheet?.kind === 'text' && (
          <div className="space-y-4">
            <p className="whitespace-pre-wrap text-tale wrap-anywhere">{sheet.dream.description}</p>
            <TagChips tags={sheet.dream.tags} owner={sheet.dream.author?.handle} />
          </div>
        )}
      </Dialog>
    </div>
  )
}

const Overlay = ({ full = false, children }: { full?: boolean; children: ReactNode }) => (
  <div className={`feed-overlay ${full ? 'inset-y-0' : ''}`}>{children}</div>
)

const NoDreams = () => (
  <div className="safe-x flex h-full flex-col items-center justify-center gap-4 text-center">
    <Blank />
    <p>這裡還沒有夢</p>
    <DreamLink to="/calendar">記下我的夢</DreamLink>
  </div>
)
