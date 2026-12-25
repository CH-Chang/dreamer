import { DreamLink } from '../../shared/ui/motion'
import { Gallery } from './Gallery'
import { People } from './People'

export default function ExplorePage() {
  return (
    <div className="space-y-5">
      <header className="grid gap-4 md:grid-cols-2 md:items-end">
        <div>
          <h1 className="font-serif text-title">探索</h1>
          <p className="text-label text-fore-dim">別人昨晚留下的標本</p>
        </div>
        <People />
      </header>
      <Gallery
        empty={
          <div className="flex flex-col items-center gap-4 py-10">
            <p>這裡還沒有夢</p>
            <DreamLink to="/calendar">記下我的夢</DreamLink>
          </div>
        }
      />
    </div>
  )
}
