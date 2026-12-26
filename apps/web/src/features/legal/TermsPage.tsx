import { HANDLE_CHANGE_DAYS } from '@dreamer/core'
import { Link } from 'react-router-dom'
import { ContactLink } from './ContactLink'
import { ageRules, effectiveNote, operator } from './operator'
import { ReadingPage, type ReadingSection } from './ReadingPage'
import { textLink } from './text'

const sections: ReadingSection[] = [
  {
    title: '誰可以使用',
    paragraphs: ageRules,
  },
  {
    title: '你的夢還是你的',
    paragraphs: [
      '你寫下的內容屬於你。設成公開，代表你同意夢貘把它顯示給所有人。',
      '改回私人或刪除後，夢貘就不再顯示，但別人可能已經看過或保存。',
    ],
  },
  {
    title: 'ID',
    paragraphs: [
      '每個人有一個公開 ID，3 到 20 個字，用小寫英文、數字和底線，以英文開頭。部分名稱保留不開放使用。',
      `每 ${HANDLE_CHANGE_DAYS} 天可以改一次。改了以後舊網址會失效，舊的 ID 會空出來，別人可以使用。`,
    ],
  },
  {
    title: '生成的額度',
    paragraphs: [
      '用系統額度生成漫畫和影片，有每天和每月的次數，以台北時間計算，目前的數字在「我的」看得到。管理員可以調整。命名和潤飾另外有每天的次數。',
      '已經交給 AI 的生成會計入次數，就算後來失敗，或你刪掉了那個夢。AI 服務沒有接受的不計入。',
      '用自己的 Gemini API 金鑰或 GCP 專案不占用系統額度，費用由你的 Google 帳號支付，並適用 Google 的條款。',
    ],
  },
  {
    title: 'AI 的作品',
    paragraphs: ['標題、潤飾、漫畫和影片由 Google 的 AI 產生，可能和你的夢不一樣，也可能生成失敗。'],
  },
  {
    title: '請不要這樣做',
    paragraphs: [
      '不要公開別人的隱私，或冒充他人。',
      '不要在夢、留言或私訊發布違法、騷擾或傷害他人的內容，也不要大量傳送廣告。',
      '不要用程式大量呼叫服務，或設法繞過次數限制。',
    ],
  },
  {
    title: '私訊、封鎖和檢舉',
    paragraphs: [
      '還不是好友時，只能先傳一則文字訊息，對方接受後才能繼續。',
      '你可以封鎖任何人，也可以檢舉帳號、留言或訊息。管理員會查看檢舉。',
      '請只傳你有權分享的檔案，傳送前也請確認對方願意收到。',
    ],
  },
  {
    title: '離開',
    paragraphs: [
      <>
        隨時可以在設定裡刪除帳號。哪些資料會移除、哪些會留下，寫在
        <Link to="/privacy" className={textLink}>
          隱私權聲明
        </Link>
        。
      </>,
    ],
  },
  {
    title: '經營者和法律',
    paragraphs: [
      <>
        夢貘由 {operator.name} 經營。有問題請來信 <ContactLink />。
      </>,
      '這份條款適用臺灣，也就是中華民國的法律。',
    ],
  },
]

export default function TermsPage() {
  return <ReadingPage title="服務條款" lead="幾件使用前說清楚的事。" sections={sections} note={effectiveNote} />
}
