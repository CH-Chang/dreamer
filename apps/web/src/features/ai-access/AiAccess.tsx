import type { User } from '@dreamer/core'
import { useState } from 'react'
import { ErrorText } from '../../shared/ui/Notice'
import { DreamButton } from '../../shared/ui/motion'
import { useAction } from '../../shared/use-action'
import { useAiGuide } from '../../stores/ai-guide'
import { forgetAiKey, useAiKey } from '../../stores/ai-key'
import { updateUser } from '../me/use-profile-editor'
import './ai-access.css'
import { checkKey, checkProject, type Finding } from './check-access'
import { FindingList } from './FindingList'

export function AiAccess({ user: { custom_gcp_project_id: project } }: { user: User }) {
  const key = useAiKey((state) => state.key)
  const open = useAiGuide((state) => state.open)
  const [findings, setFindings] = useState<Finding[] | null>(null)
  const test = useAction(async () => {
    setFindings(null)
    setFindings(await (key ? checkKey(key) : checkProject(project)))
  })
  const removal = useAction(async () => {
    setFindings(null)
    test.clearError()
    await (key ? forgetAiKey() : updateUser({ custom_gcp_project_id: '' }))
  })

  return (
    <div className="grid gap-3">
      {key || project ? (
        <>
          <p className="wrap-anywhere">
            {key ? '使用 Gemini API 金鑰，只存在這台裝置。' : `使用 GCP 專案「${project}」。`}
          </p>
          <div className="actions md:justify-start">
            <DreamButton type="button" variant="ghost" loading={test.busy} onClick={test.run}>
              測試
            </DreamButton>
            <DreamButton type="button" variant="ghost" onClick={() => open('choose')}>
              更換
            </DreamButton>
            <DreamButton type="button" variant="quiet" loading={removal.busy} onClick={removal.run}>
              移除
            </DreamButton>
          </div>
        </>
      ) : (
        <>
          <p className="text-small text-fore-dim">還沒設定。費用由 Google 直接向你的帳號收取。</p>
          <DreamButton type="button" variant="ghost" onClick={() => open()} className="md:justify-self-start">
            開始設定
          </DreamButton>
        </>
      )}
      <ErrorText>{test.error ?? removal.error}</ErrorText>
      {findings && <FindingList findings={findings} />}
      <DreamButton type="button" variant="quiet" onClick={() => open('key')} className="md:-ml-2.5 md:justify-self-start">
        怎麼取得金鑰
      </DreamButton>
    </div>
  )
}
