import { DAILY_SUGGESTIONS } from '@dreamer/core'
import { Link } from 'react-router-dom'
import { textLink } from '../legal/text'
import { Constellation } from './Constellation'
import { MatchForm } from './MatchForm'

const steps = [
  `每天最多遇見 ${DAILY_SUGGESTIONS} 個夢境相像的人。先看到的只有代號、年齡範圍、地區、性別和都夢見過的意象。`,
  '雙方都想聊，才會開始匿名聊天。聊得越多，就越認識對方。',
  '最後兩人都願意，才會看到彼此的名字和個人頁。',
]

export const MatchIntro = () => (
  <div className="grid gap-8">
    <header className="grid gap-4">
      <h2 className="text-heading">夢友</h2>
      <Constellation seed="夢友" stage={3} className="max-w-sm" />
      <p>有人和你作著相像的夢。</p>
      <ol className="match-steps">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="text-sm text-fore-dim">
        只用你公開的夢來比對，夢的文字會交給 Cloudflare 的 AI 計算相像程度。私人的夢不會用到。隨時可以離開，下面的資料會立刻刪除。詳情寫在
        <Link to="/privacy" className={textLink}>
          隱私權聲明
        </Link>
        。
      </p>
    </header>
    <MatchForm profile={null} action="加入夢友" />
  </div>
)
