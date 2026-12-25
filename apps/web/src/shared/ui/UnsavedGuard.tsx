import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'
import { MessageBox } from './MessageBox'

// The router allows one guard at a time, so use one per page.
export function UnsavedGuard({ when }: { when: boolean }) {
  const blocker = useBlocker(when)

  useEffect(() => {
    if (!when) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [when])

  return (
    <MessageBox
      open={blocker.state === 'blocked'}
      title="還沒儲存"
      message="離開會失去剛才的修改。"
      confirmText="放棄修改"
      cancelText="繼續編輯"
      onConfirm={() => blocker.proceed?.()}
      onCancel={() => blocker.reset?.()}
    />
  )
}
