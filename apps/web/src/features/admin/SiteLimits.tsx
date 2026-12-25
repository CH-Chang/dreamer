import { DreamButton } from '../../shared/ui/motion'
import { ErrorText, LoadError } from '../../shared/ui/Notice'
import { Spinner } from '../../shared/ui/Spinner'
import { AmountField } from './AmountField'
import { kindName } from './kinds'
import { useSiteLimits } from './use-site-limits'

export function SiteLimits() {
  const { rows, loadError, reload, change, canSave, save, busy, saved, error } = useSiteLimits()

  return (
    <form
      aria-labelledby="site-heading"
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <h2 id="site-heading" className="font-serif text-xl">
        全站每日上限
      </h2>
      <p className="text-sm text-fore-dim">所有人合計使用系統額度的次數，台北時間午夜重新計算，0 代表停用。</p>
      {!rows && (loadError ? <LoadError error={loadError} onRetry={reload} /> : <Spinner />)}
      {rows && (
        <>
          <div className="limit-rows">
            {rows.map(({ type, used, amount }) => (
              <div key={type} className="limit-row limit-row-default">
                <span className="limit-name">{kindName(type)}</span>
                <span className="self-center tabular-nums">
                  <span className="limit-label">今天已用</span> {used}
                </span>
                <div className="limit-amount">
                  <span aria-hidden="true" className="limit-label">
                    每日
                  </span>
                  <AmountField
                    label={`${kindName(type)}全站上限`}
                    value={amount}
                    onChange={(value) => change(type, value)}
                  />
                </div>
              </div>
            ))}
          </div>
          <ErrorText>{error}</ErrorText>
          <div className="mt-1 flex items-center gap-4">
            <DreamButton loading={busy} disabled={!canSave}>
              儲存全站上限
            </DreamButton>
            <span role="status" className="text-label text-fore-dim">
              {saved && '已儲存'}
            </span>
          </div>
        </>
      )}
    </form>
  )
}
