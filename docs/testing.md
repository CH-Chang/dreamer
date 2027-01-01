# 測試範圍

E2E 走過使用者實際操作的流程，在 GitHub Actions 分 4 組執行，外部服務全部是假的。規則的細節、錯誤訊息與少見的狀態由單元測試負責。

E2E 檔案在 `apps/web/e2e`，省略 `.e2e.ts`。單元測試在各套件的 `test` 與 `apps/web/src` 的 `__tests__`。標記 `@desktop` 的 E2E 與畫面大小無關，不在手機尺寸重複執行。

| 功能 | E2E | 只有單元測試 |
|---|---|---|
| 寫夢、一天多個夢、編輯、刪除、編輯紀錄 | `ui/dreams` | |
| 發布步驟、公開與私人、夜裡與午睡 | `ui/publishing`、`harness/privacy` | |
| 草稿、語音、候選標題、潤飾、離開前確認 | `ui/journal`、`ui/dreams` | 語音錯誤、每天 20 次、登出清除草稿 |
| 類別與標籤 | `ui/journal`、`ui/composing`、`ui/dreams` | 別人只看得到公開夢境的類別 |
| 搜尋 | `ui/search`、`ui/composing` | 無法辨識的日期 |
| 漫畫 | `ui/admin`、`harness/artworks`、`harness/media` | 失敗後重試、重新儲存、放大檢視 |
| 影片，離開後繼續、完成通知與下載 | `ui/journal`、`harness/artworks` | 30 分鐘與 24 小時逾時、過期的結果 |
| 從 Drive 消失的作品 | `ui/lost-works`、`harness/media` | 各種錯誤都不標記、恢復作品、Google Drive 模式 |
| 自己的金鑰與 GCP 專案、引導 | `standalone/models` | 在伺服器模式切換 AI 模式 |
| 額度與全站上限 | `ui/admin`、`harness/artworks` | 同時送出的請求、重新註冊、台北時間的日與月、「我的」的剩餘次數 |
| 探索的影片與文字篩選、載入更多、返回原位 | `ui/browsing`、`ui/visitor` | 讀不到的圖片 |
| 動態的切換、播放、全文、分享、留言 | `ui/browsing`、`ui/sharing` | 滾輪慣性 |
| 夢留下的東西、明信片與藏書票 | `ui/keepsakes` | 避開難受的夢、合作物品、關閉 |
| 動態與探索的廣告 | `ui/ads` | 版位的位置、聯播網的廣告 |
| 複製連結與分享連結 | `ui/sharing` | |
| 留言、回覆、提及、刪除 | `ui/comments` | 改 ID 後的提及、已離開的留言者 |
| 關注、好友、名單、只看關注的人 | `ui/people` | 失敗後恢復、分頁 |
| 封鎖、解除封鎖、檢舉與管理員處理 | `ui/people` | 處理失敗後恢復 |
| 訊息、訊息請求、已讀、收回、刪除對話 | `ui/messages` | 失敗後重試、取消上傳、拒絕請求、已離開的人 |
| 訊息的圖片與音訊 | `ui/messages` | 檔案大小與類型 |
| 只能看一次的照片 | `ui/messages` | 載入失敗與逾時、離開畫面、擋下截圖、刪除 Drive 的檔案 |
| 錄音 | `ui/voice-message` | 5 分鐘上限、權限被拒、和語音輸入輪流使用麥克風 |
| 即時連線 | | 重新連線、背景時關閉、改用定時更新 |
| 夢友的加入、邀請、匿名聊天、階段、認出彼此、離開 | `ui/matching` | 條件的組合、想認識誰的提醒、略過與婉拒、檢舉 |
| 登入、註冊、同意條款、登入過期、登出所有裝置 | `ui/session`、`ui/account`、`harness/session` | 請求簽章與 `nonce` 的細節 |
| 兩步驟驗證、備用碼、通行密鑰 | `ui/security` | 確認的有效時間、關閉提示、還沒存好的備用碼 |
| 安全標頭 | `harness/headers`，其他 E2E 也在同一份 CSP 下執行 | 程式使用的主機與 CSP 一致 |
| 操作頻率與每日新增上限 | | API 的 `limits.spec.ts` |
| 個人檔案、大頭照、ID 每 30 天一次、個人頁 | `ui/account` | ID 的格式 |
| 預設公開設定、偏好語言、下載資料 | `ui/settings` | 語言對提示詞的影響 |
| 刪除帳號 | `ui/account` | 留在別人夢裡的留言 |
| 管理員的預設額度、個人額度、模型 | `ui/admin`、`harness/models` | 編輯與移除個人額度 |
| 隱私權聲明、服務條款與關於 | `ui/layout` | 關於 |
| 手機、平板與橫向版面、減少動態效果 | `ui/layout` | 場景的細節 |
| 選擇連線方式、Google Drive 模式 | `standalone/connection`、`standalone/models` | 試算表的讀寫 |
| App 的返回、離開確認、原生登入、通行密鑰、防止螢幕截圖 | | `platform/native`，實機操作需人工確認 |

沒有自動測試的有：月曆的未來日期不能選取、漫畫篩選、命名 10 秒逾時、大頭照縮小、探索圖磚的滑鼠預覽、App 的系統分享選單、訊息的影片附件、貼上與拖放檔案、手機鍵盤開啟時的對話版面、在 App 裡錄音。E2E 的伺服器沒有即時連線，訊息以定時更新送達。
