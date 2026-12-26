import { useConnection } from '../../stores/connection'

const facts = [
  '檔案在你自己的 Google 雲端硬碟，使用你的空間。',
  '你可以在雲端硬碟替資料夾改名，或移到任何資料夾裡，夢貘都找得到。',
  '刪除檔案後，作品會顯示為遺失，夢的文字會留著。',
  '把夢設為私人，不會改變雲端硬碟的共用設定。資料夾放進共用資料夾後，那些人就看得到裡面的檔案。',
]
const serverFacts = [
  '每個檔案會分享給夢貘的服務帳號讀取，作品才能在夢貘裡顯示。',
  '公開的夢如果作品都遺失了，會自動改為私人。',
  '私訊傳出的檔案放在「私訊」子資料夾，刪除後雙方都會看到檔案已遺失。',
]

export function StorageFacts() {
  const isServer = useConnection((state) => state.mode === 'server')

  return (
    <ul className="grid list-disc gap-1.5 pl-5 text-small text-fore-dim">
      {(isServer ? [...facts, ...serverFacts] : facts).map((fact) => (
        <li key={fact}>{fact}</li>
      ))}
    </ul>
  )
}
