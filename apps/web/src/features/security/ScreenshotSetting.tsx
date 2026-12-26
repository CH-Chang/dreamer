import { useEffect, useState } from 'react'
import { Screenshots } from '../../platform/native/screenshots-plugin'
import { Row } from '../../shared/ui/Row'
import { useAction } from '../../shared/use-action'
import { RowNote } from '../settings/RowNote'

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
    <>
      <Row
        icon="capture"
        label={
          <label htmlFor="screenshot" className="cursor-pointer after:absolute after:inset-0">
            防止螢幕截圖
          </label>
        }
        hint={
          <span id="screenshot-hint">
            這支手機上的夢貘不能被截圖、錄影或分享畫面，最近使用的 App 裡也看不到內容。別的裝置不受影響。
          </span>
        }
        end={
          <input
            type="checkbox"
            role="switch"
            id="screenshot"
            aria-describedby="screenshot-hint"
            checked={blocked}
            disabled={busy}
            onChange={(event) => run(event.target.checked)}
            className="switch"
          />
        }
      />
      <RowNote warn>{error}</RowNote>
    </>
  )
}
