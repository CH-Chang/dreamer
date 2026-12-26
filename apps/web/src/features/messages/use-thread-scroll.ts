import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { loadOlder, markRead } from '../../stores/messages'

const NEAR_BOTTOM = 80
const NEAR_TOP = 600

interface Options {
  handle: string
  count: number
  newest: string | undefined
  isMine: boolean
  unread: number | undefined
}

// The box is laid out from its bottom, where scrollTop is 0, so older messages above never move the ones on screen.
export function useThreadScroll({ handle, count, newest, isMine, unread }: Options) {
  const boxRef = useRef<HTMLDivElement>(null)
  const height = useRef(0)
  const shownNewest = useRef(newest)
  const [hasNews, setHasNews] = useState(false)

  const isAtBottom = () => boxRef.current!.scrollTop > -NEAR_BOTTOM

  const see = useEffectEvent(() => {
    if (document.hidden || !isAtBottom()) return
    setHasNews(false)
    void markRead(handle)
  })

  const fill = useCallback(() => {
    const { scrollHeight, clientHeight, scrollTop } = boxRef.current!
    if (scrollHeight - clientHeight + scrollTop < NEAR_TOP) void loadOlder(handle)
  }, [handle])

  useLayoutEffect(() => {
    if (shownNewest.current === newest) return
    const box = boxRef.current!
    shownNewest.current = newest
    if (isMine || isAtBottom()) box.scrollTop = 0
    else {
      box.scrollTop -= box.scrollHeight - height.current
      setHasNews(true)
    }
  }, [newest, isMine])

  useLayoutEffect(() => {
    height.current = boxRef.current!.scrollHeight
  })

  useEffect(() => fill(), [fill, count])

  useEffect(() => {
    see()
    document.addEventListener('visibilitychange', see)
    return () => document.removeEventListener('visibilitychange', see)
  }, [newest, unread])

  return {
    boxRef,
    hasNews,
    onScroll: () => {
      fill()
      if (!isAtBottom()) return
      setHasNews(false)
      if (!document.hidden) void markRead(handle)
    },
    toBottom: () => {
      boxRef.current!.scrollTop = 0
    },
  }
}
