import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AiError, type Remedy } from '../../app/ai-client'
import { prepareGoogle } from '../../app/google-access'
import { useBackLayer } from '../../platform/native'
import { ErrorText } from '../../shared/ui/Notice'
import { DreamButton } from '../../shared/ui/motion'
import { useAction } from '../../shared/use-action'
import { useAiGuide } from '../../stores/ai-guide'
import { forgetAiKey, saveAiKey } from '../../stores/ai-key'
import { useSession } from '../../stores/session'
import { updateUser } from '../me/use-profile-editor'
import './ai-access.css'
import { checkKey, checkProject, type Finding } from './check-access'
import { FindingList } from './FindingList'
import { GoogleLink } from './GoogleLink'

interface Props {
  doneLabel: string
  onDone: () => void
  onSkip?: () => void
}

export function AiGuide({ doneLabel, onDone, onSkip }: Props) {
  const { path, go } = useAiGuide()
  const [findings, setFindings] = useState<Finding[] | null>(null)
  const back = () => go('choose')

  useBackLayer(path !== 'choose' && !findings, back)

  if (findings) {
    return (
      <GuideView label="測試結果">
        <p role="status">設定完成，已經連上 Google。</p>
        <FindingList findings={findings} />
        <p className="ai-note">測試不會生成作品，也不收費。之後生成時若還缺什麼，會再告訴你怎麼做。</p>
        <DreamButton type="button" onClick={onDone} className="md:justify-self-start">
          {doneLabel}
        </DreamButton>
      </GuideView>
    )
  }
  if (path === 'key') return <KeySteps onBack={back} onReady={setFindings} />
  if (path === 'project') return <ProjectSteps onBack={back} onReady={setFindings} />

  return (
    <GuideView label="選擇方式">
      <p>AI 可以替夢命名、潤飾文字，也能畫成漫畫、做成影片。費用由 Google 直接向你的帳號收取。</p>
      <div className="ai-choices">
        <button type="button" className="panel ink ai-choice" onClick={() => go('key')}>
          <span>
            Gemini API 金鑰
            <span className="ai-badge">推薦</span>
          </span>
          <span className="ai-note">步驟較少。命名和潤飾有免費額度，漫畫和影片要付費。</span>
        </button>
        <button type="button" className="panel ink ai-choice" onClick={() => go('project')}>
          <span>我的 GCP 專案</span>
          <span className="ai-note">適合用過 Google Cloud 的人。費用依 Google Cloud 的價格計算。</span>
        </button>
      </div>
      {onSkip && (
        <DreamButton type="button" variant="quiet" onClick={onSkip} className="md:-ml-2.5 md:justify-self-start">
          先略過
        </DreamButton>
      )}
    </GuideView>
  )
}

function GuideView({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => ref.current!.focus(), [])

  return (
    <section ref={ref} tabIndex={-1} aria-label={label} className="ai-guide">
      {children}
    </section>
  )
}

interface StepsProps {
  onBack: () => void
  onReady: (findings: Finding[]) => void
}

function useCheck(check: () => Promise<Finding[]>, onReady: (findings: Finding[]) => void) {
  const [remedy, setRemedy] = useState<Remedy | null>(null)
  const action = useAction(async () => {
    setRemedy(null)
    try {
      onReady(await check())
    } catch (error) {
      if (error instanceof AiError) setRemedy(error.remedy)
      throw error
    }
  })
  return { ...action, page: action.error ? remedy?.page : undefined }
}

function KeySteps({ onBack, onReady }: StepsProps) {
  const [key, setKey] = useState('')
  const check = useCheck(async () => {
    const findings = await checkKey(key)
    if (useSession.getState().user?.ai_mode !== 'custom') await updateUser({ ai_mode: 'custom' })
    await saveAiKey(key)
    return findings
  }, onReady)

  return (
    <GuideView label="取得金鑰">
      <ol className="ai-steps">
        <li>
          開啟 Google AI Studio 的金鑰頁。
          <GoogleLink page="keys">開啟 AI Studio</GoogleLink>
        </li>
        <li>用要付費的 Google 帳號登入，並同意 Google 的條款。</li>
        <li>列表裡有金鑰就用那一把。沒有的話，按「Create API key」建立。</li>
        <li>複製整串金鑰，再回到這裡。</li>
        <li>
          想做漫畫或影片，到專案頁按「Set up billing」開啟帳單，通常要先預付至少 5 美元。只用文字可以跳過。
          <GoogleLink page="projects">開啟專案頁</GoogleLink>
        </li>
        <li>
          貼上金鑰並測試。
          <CheckForm
            id="ai-key"
            label="Gemini API 金鑰"
            hint="金鑰只存在這台裝置，只會傳給 Google。登出或更換連線、帳號時會刪除。"
            action="測試金鑰"
            value={key}
            onChange={setKey}
            isSecret
            check={check}
          />
        </li>
      </ol>
      <ul className="ai-notes">
        <li>使用免費額度時，Google 可能用你的夢改善產品，也可能由人工審閱。開啟帳單後就不會用來改善產品。</li>
        <li>儲存新的夢時，會自動送出文字取標題。</li>
        <li>Google 的條款寫明，Gemini API 是給開發者用在專業或商業用途，不是給一般消費者。貼上金鑰前請先看過條款。</li>
        <li>在歐洲經濟區、瑞士和英國，只能使用付費方案。</li>
        <li>按鈕名稱可能隨 Google 的語言不同。</li>
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <BackButton onClick={onBack} />
        <GoogleLink page="terms">Gemini API 條款</GoogleLink>
      </div>
    </GuideView>
  )
}

function ProjectSteps({ onBack, onReady }: StepsProps) {
  const { project } = useAiGuide()
  const check = useCheck(async () => {
    const findings = await checkProject(project)
    await updateUser({ ai_mode: 'custom', custom_gcp_project_id: project })
    await forgetAiKey()
    return findings
  }, onReady)

  useEffect(() => {
    prepareGoogle().catch(() => undefined)
  }, [])

  return (
    <GuideView label="準備 GCP 專案">
      <ol className="ai-steps">
        <li>
          登入 Google Cloud，輸入專案名稱，按「Create」。
          <GoogleLink page="newProject">建立專案</GoogleLink>
        </li>
        <li>
          在帳單頁找到這個專案，用「Change billing」連結帳單帳戶。
          <GoogleLink page="projectBilling">開啟帳單頁</GoogleLink>
        </li>
        <li>
          選擇這個專案，按「Enable」啟用 Agent Platform API。
          <GoogleLink page="projectApi">開啟 API 頁</GoogleLink>
        </li>
        <li>
          在歡迎頁上方選擇專案，複製專案 ID。
          <GoogleLink page="projectId">開啟歡迎頁</GoogleLink>
        </li>
        <li>
          貼上專案 ID 並測試。
          <CheckForm
            id="gcp-project"
            label="GCP 專案 ID"
            hint="測試時 Google 會請你授權使用這個專案。"
            action="測試專案"
            value={project}
            onChange={(value) => useAiGuide.setState({ project: value })}
            check={check}
          />
        </li>
      </ol>
      <ul className="ai-notes">
        <li>按鈕名稱可能隨 Google 的語言不同。</li>
      </ul>
      <BackButton onClick={onBack} />
    </GuideView>
  )
}

const BackButton = ({ onClick }: { onClick: () => void }) => (
  <DreamButton type="button" variant="quiet" onClick={onClick} className="md:-ml-2.5 md:justify-self-start">
    換一種方式
  </DreamButton>
)

interface CheckFormProps {
  id: string
  label: string
  hint: string
  action: string
  value: string
  onChange: (value: string) => void
  isSecret?: boolean
  check: ReturnType<typeof useCheck>
}

function CheckForm({ id, label, hint, action, value, onChange, isSecret, check }: CheckFormProps) {
  const { run, busy, error, page, clearError } = check

  return (
    <form
      className="ai-form"
      onSubmit={(event) => {
        event.preventDefault()
        void run()
      }}
    >
      <div>
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        <input
          id={id}
          value={value}
          onChange={(event) => {
            onChange(event.target.value.trim())
            clearError()
          }}
          required
          aria-invalid={error != null}
          readOnly={busy}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          data-1p-ignore={isSecret}
          data-lpignore={isSecret}
          aria-describedby={`${id}-hint`}
          className={isSecret ? 'field ai-secret' : 'field'}
        />
        <p id={`${id}-hint`} className="ai-note mt-1.5">
          {hint}
        </p>
      </div>
      <ErrorText>{error}</ErrorText>
      {page && <GoogleLink page={page}>前往處理</GoogleLink>}
      <DreamButton loading={busy} className="md:justify-self-start">
        {action}
      </DreamButton>
    </form>
  )
}
