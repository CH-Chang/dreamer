import { localTime } from '../../shared/dates'
import { LoadError } from '../../shared/ui/Notice'
import { Spinner } from '../../shared/ui/Spinner'
import { kindNames } from '../artworks/use-artworks'
import { useHistory } from './use-dream'

const labels: Record<string, string> = {
  title: '標題',
  title_candidates: '候選標題',
  description: '內文',
  tags: '標籤',
  visibility: '公開設定',
  kind: '時間',
}

const valueNames: Record<string, string> = { public: '公開', private: '私人', night: '夜裡', nap: '午睡' }

const isKind = (value: string): value is keyof typeof kindNames => Object.hasOwn(kindNames, value)

const withoutValues = new Set(['tags', 'title_candidates'])

export function EditHistory({ dreamId }: { dreamId: string }) {
  const { data: logs, error, reload } = useHistory(dreamId)

  if (!logs) return error ? <LoadError error={error} onRetry={reload} /> : <Spinner />
  if (!logs.length) return <p className="text-fore-dim">還沒有編輯紀錄</p>

  return (
    <ul aria-label="編輯紀錄" tabIndex={0} className="max-h-80 divide-y divide-line overflow-y-auto pr-3">
      {logs.map(({ id, created_at, changes }) => (
        <li key={id} className="space-y-1 py-3 text-[0.9375rem]">
          <time dateTime={created_at} className="text-label text-fore-faint">
            {localTime(created_at)}
          </time>
          {Object.entries(changes).map(([field, { from, to }]) =>
            field === 'lost' && isKind(from) ? (
              <p key={field}>{kindNames[from]}已遺失，在 Google 雲端硬碟找不到檔案</p>
            ) : (
              <p key={field} className="wrap-anywhere">
                <span className="text-accent">{labels[field] ?? field}</span>
                {withoutValues.has(field) ? ' 已變更' : ` 從「${valueNames[from] ?? (from || '空白')}」改為「${valueNames[to] ?? (to || '空白')}」`}
              </p>
            ),
          )}
        </li>
      ))}
    </ul>
  )
}
