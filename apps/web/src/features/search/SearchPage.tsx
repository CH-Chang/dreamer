import { useSearchParams } from 'react-router-dom'
import { LoadError } from '../../shared/ui/Notice'
import { SearchListSkeleton } from '../../shared/ui/Skeleton'
import { DreamPreview } from '../dreams/DreamPreview'
import { BackToMe } from '../me/BackToMe'
import { SearchBox } from './SearchBox'
import { useSearch } from './use-search'

export default function SearchPage() {
  const [params] = useSearchParams()
  const query = (params.get('q') ?? '').trim()

  return (
    <div className="mx-auto grid max-w-2xl gap-6">
      <header className="grid gap-1">
        <BackToMe />
        <h1 className="font-serif text-title">{query ? '搜尋結果' : '搜尋'}</h1>
      </header>
      <div>
        <SearchBox key={query} initialQuery={query} />
        <p className="mt-2 text-label text-fore-dim">也可以輸入 #類別、since:2026-01 或 to:2026-12-31</p>
      </div>
      {query && <Results query={query} />}
    </div>
  )
}

function Results({ query }: { query: string }) {
  const { results, invalidDates, error, retry } = useSearch(query)

  return (
    <>
      {invalidDates.length > 0 && (
        <p role="alert" className="text-sm text-warn wrap-anywhere">
          看不懂這些日期，已略過：{invalidDates.join('、')}
        </p>
      )}
      {!results && (error ? <LoadError error={error} onRetry={retry} /> : <SearchListSkeleton />)}
      {results && (
        <p role="status" className="font-whisper text-fore-dim">
          {results.length ? `共 ${results.length} 則` : '找不到符合的夢境'}
        </p>
      )}
      <ul aria-label="搜尋結果" className="grid gap-3">
        {results?.map((dream) => (
          <li key={dream.id}>
            <DreamPreview dream={dream} showDate />
          </li>
        ))}
      </ul>
    </>
  )
}
