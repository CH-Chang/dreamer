import { useNavigate } from 'react-router-dom'
import { Icon, OmenAvatar } from '../../shared/motifs'
import { DreamButton, DreamLink } from '../../shared/ui/motion'
import { LoadError } from '../../shared/ui/Notice'
import { Skeleton } from '../../shared/ui/Skeleton'
import { Gallery } from '../explore/Gallery'
import { usePerson } from './use-person'

export default function PersonPage({ handle }: { handle: string }) {
  const { person, error, reload } = usePerson(handle)

  if (error) return <LoadError error={error} onRetry={reload} />
  if (person === null) return <NobodyFound />

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <BackButton />
        {person ? (
          <div className="flex items-center gap-5">
            <OmenAvatar seed={person.handle} src={person.avatar_url} size={68} name={person.name} />
            <div className="min-w-0">
              <h1 className="font-serif text-title wrap-anywhere">{person.name}</h1>
              <p className="text-label text-accent">@{person.handle}</p>
              {person.bio && (
                <p className="max-w-[28em] whitespace-pre-wrap text-[0.9375rem] wrap-anywhere">{person.bio}</p>
              )}
              <p className="text-label text-fore-dim">{person.public_dreams} 個公開的夢</p>
            </div>
          </div>
        ) : (
          <Skeleton className="h-24 w-64" />
        )}
      </header>
      <Gallery author={handle} empty="還沒有公開的夢" />
    </div>
  )
}

function BackButton() {
  const navigate = useNavigate()
  return (
    <DreamButton
      type="button"
      variant="quiet"
      icon={<Icon name="back" />}
      onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/explore'))}
      className="-ml-2.5"
    >
      回上一頁
    </DreamButton>
  )
}

const NobodyFound = () => (
  <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-4 text-center">
    <h1 className="font-serif text-title">找不到這位作夢的人</h1>
    <DreamLink to="/explore" variant="ghost">
      回到探索
    </DreamLink>
  </div>
)
