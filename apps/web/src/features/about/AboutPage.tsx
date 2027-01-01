import { ContactLink } from '../legal/ContactLink'
import { operator } from '../legal/operator'
import { ReadingPage, type ReadingSection } from '../legal/ReadingPage'

const sections: ReadingSection[] = [
  {
    title: '夢貘做什麼',
    paragraphs: [
      '你寫下夢，牠記住日期、分好類別，再把它畫成漫畫或影片。',
      '不想讓人看見的夢，設成私人，別的使用者就讀不到。',
    ],
  },
  {
    title: '啟發',
    paragraphs: [
      '這個應用程式的誕生，源於影視颶風對於創意工具與內容創作的熱情。他們不斷探索科技與敘事的交界，啟發了我們用新的方式記錄與分享夢境。感謝影視颶風為這個世界帶來的靈感與動力。',
    ],
  },
  {
    title: '聯絡',
    paragraphs: [
      <>
        夢貘由 {operator.name} 經營，提供給年滿 {operator.minimumAge} 歲的人使用。有建議或問題，歡迎來信 <ContactLink />
      </>,
      '比特反轉計畫#夢貘',
    ],
  },
]

export default function AboutPage() {
  return <ReadingPage title="關於夢貘" lead="夢貘是一隻替人收著夢的獸。" sections={sections} />
}
