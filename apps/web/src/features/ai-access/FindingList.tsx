import type { ModelKind } from '@dreamer/core'
import { Icon } from '../../shared/motifs'
import type { Finding } from './check-access'
import { GoogleLink } from './GoogleLink'

const labels: Record<ModelKind, string> = { text: '命名和潤飾', comic: '漫畫', video: '影片' }

const states: Record<Finding['state'], string> = {
  ready: '可以使用',
  billing: '需要帳單',
  missing: '這把金鑰目前沒有可用的模型',
}

export const FindingList = ({ findings }: { findings: Finding[] }) => (
  <div className="grid gap-2">
    <ul className="ai-findings">
      {findings.map(({ kind, state }) => (
        <li key={kind} data-state={state}>
          <Icon name={state === 'ready' ? 'check' : state === 'billing' ? 'more' : 'close'} />
          <span>{labels[kind]}</span>
          <span className="text-fore-dim">{states[state]}</span>
        </li>
      ))}
    </ul>
    {findings.some(({ state }) => state === 'billing') && (
      <>
        <p className="ai-note">
          漫畫和影片沒有免費額度，專案開啟帳單後才能製作。免費的測試看不出帳單狀態，已經開啟的話可以直接使用。
        </p>
        <GoogleLink page="projects">開啟帳單設定</GoogleLink>
      </>
    )}
  </div>
)
