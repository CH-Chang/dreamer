import { LoadError } from '../../shared/ui/Notice'
import { Spinner } from '../../shared/ui/Spinner'
import { BackToMe } from '../me/BackToMe'
import './admin.css'
import { DefaultLimits } from './DefaultLimits'
import { ModelSettings } from './ModelSettings'
import { PersonalLimits } from './PersonalLimits'
import { Reports } from './Reports'
import { SiteLimits } from './SiteLimits'
import { useRateLimits } from './use-rate-limits'

export default function AdminPage() {
  const { loaded, error, reload, defaults, personal, remove } = useRateLimits()

  return (
    <div className="grid max-w-3xl gap-11">
      <header className="grid gap-1">
        <BackToMe />
        <h1 className="font-serif text-title">管理</h1>
        <p className="text-sm text-fore-dim">只有管理員看得到</p>
      </header>
      <Reports />
      <SiteLimits />
      {!loaded && (error ? <LoadError error={error} onRetry={reload} /> : <Spinner />)}
      {loaded && (
        <>
          <DefaultLimits defaults={defaults} />
          <PersonalLimits personal={personal} remove={remove} />
        </>
      )}
      <ModelSettings />
    </div>
  )
}
