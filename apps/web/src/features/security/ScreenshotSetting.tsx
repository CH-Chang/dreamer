import { useEffect, useState } from 'react'
import { Screenshots } from '../../platform/native/screenshots-plugin'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { SecurityRow } from './SecurityRow'

export default function ScreenshotSetting() {
  const [blocked, setBlocked] = useState<boolean | null>(null)
  const { run, busy, error } = useAction(async (next: boolean) => {
    await Screenshots.block({ blocked: next })
    setBlocked(next)
  })

  useEffect(() => {
    Screenshots.read().then(
      ({ blocked }) => setBlocked(blocked),
      () => undefined,
    )
  }, [])
  if (blocked === null) return null

  return (
    <SecurityRow icon="capture" title="螢幕截圖" state={blocked ? '已防止' : '未防止'} active={blocked}>
      <label className="option">
        <input
          type="checkbox"
          role="switch"
          checked={blocked}
          disabled={busy}
          onChange={(event) => run(event.target.checked)}
          aria-describedby="screenshot-hint"
          className="tick"
        />
        防止螢幕截圖
      </label>
      <p id="screenshot-hint" className="text-sm text-fore-dim">
        這支手機上的夢貘不能被截圖、錄影或分享畫面，最近使用的 App 裡也看不到內容。別的裝置不受影響。
      </p>
      <ErrorText>{error}</ErrorText>
    </SecurityRow>
  )
}
