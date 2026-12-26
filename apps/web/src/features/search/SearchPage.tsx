import { useSearchParams } from 'react-router-dom'
import { Blank } from '../../shared/engraving'
import { LoadError } from '../../shared/ui/Notice'
import { PageHead } from '../../shared/ui/PageHead'
import { SearchListSkeleton } from '../../shared/ui/Skeleton'
import { DreamPreview } from '../dreams/DreamPreview'
import { BackToMe } from '../me/BackToMe'
import { SearchBox } from './SearchBox'
import { useSearch } from './use-search'

export default function SearchPage() {
  const [params] = useSearchParams()
  const query = (params.get('q') ?? '').trim()

  return (
    <div className="page mx-auto w-full max-w-2xl">
      <PageHead title={query ? '搜尋結果' : '搜尋'} back={<BackToMe />} />
      <div>
        <SearchBox key={query} initialQuery={query} />
        <p className="mt-2 text-small text-fore-dim">也可以輸入 #類別、since:2026-01 或 to:2026-12-31</p>
      </div>
      {query ? <Results query={query} /> : <Blank className="justify-self-center" />}
    </div>
  )
}

function Results({ query }: { query: string }) {
  const { results, invalidDates, error, retry } = useSearch(query)

  return (
    <div className="grid gap-4">
      {invalidDates.length > 0 && (
        <p role="alert" className="text-small text-warn wrap-anywhere">
          看不懂這些日期，已略過：{invalidDates.join('、')}
        </p>
      )}
      {!results && (error ? <LoadError error={error} onRetry={retry} /> : <SearchListSkeleton />)}
      {results && (
        <p role="status" className="text-small text-fore-dim">
          {results.length ? `共 ${results.length} 則` : '找不到符合的夢境'}
        </p>
      )}
      <ul aria-label="搜尋結果" className="dream-list empty:hidden">
        {results?.map((dream) => (
          <li key={dream.id}>
            <DreamPreview dream={dream} showDate />
          </li>
        ))}
      </ul>
    </div>
  )
}
