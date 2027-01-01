# 架構

| 位置 | 內容 |
|---|---|
| `packages/core/src/domain` | 資料型別、輸入驗證、額度計算、AI 提示詞與 Vertex 請求格式 |
| `packages/core/src/usecases` | 夢境、作品、留言、類別、使用者的操作與權限 |
| `packages/core/src/ports` | `Store`、`Counters` 與 `Embed` 介面 |
| `packages/core/src/signing` | 請求簽章，瀏覽器與 API 共用 |
| `packages/storage/src` | `memory`、`sql` 的 D1 與 SQLite、`google-sheets` |
| `apps/api` | Hono API，`worker.ts` 與 `node.ts` 共用 `app.ts` |
| `apps/web` | 網頁，也是 App 的畫面 |
| `apps/android` | Android App 與它的原生版，見[原生 Android App](android.md) |
| `apps/mobile` | App 裡的網頁版，以 Capacitor 包裝，見[手機 App](mobile.md) |

畫面只呼叫 `Gateway`。伺服器模式由 API 執行 usecase；Google Drive 模式沒有伺服器，由瀏覽器直接執行同一份 usecase。每個 usecase 的第一個參數是目前使用者的 `id`，未登入時為 `null`，權限一律在 usecase 判斷。

```text
伺服器模式：瀏覽器 → API → usecases → Store → D1、SQLite、Google Sheets
Drive 模式：瀏覽器 → usecases → Store → 使用者自己的 Google Sheets
```

`createApp` 的外部依賴全部由參數傳入，包含儲存、登入驗證、`fetch` 與時鐘。`environment.ts` 負責把環境變數轉成這些參數。

## API

| 路徑 | 用途 |
|---|---|
| `GET /api/health` | 健康檢查 |
| `GET /api/config` | 網頁的 Google 用戶端 ID 與服務帳戶 Email |
| `GET /api/session/nonce` | 取得登入用的 `nonce`，30 分鐘內有效，只能使用一次 |
| `POST /api/session` | `{provider, credential, nonce}` 登入，目前只有 `google`；尚未確認年滿 18 歲並同意條款時，需帶 `acceptedTerms: true`，新使用者可帶 `handle` |
| `POST /api/session/second` | 完成兩步驟驗證，`{ticket, method, code?, passkey?}` |
| `POST /api/passkeys/challenge` | 通行密鑰的驗證選項，`{ticket?}` → `{options}` |
| `POST /api/session/passkey` | 以通行密鑰登入，`{passkey}` |
| `POST /api/security/…` | 帳號安全：`read`、`confirm`、`totp`、`passkeys`、`two-step` 與 `recovery-codes` |
| `GET /.well-known/assetlinks.json` | 可以使用通行密鑰的 Android App |
| `GET /.well-known/webauthn` | 可以使用同一組通行密鑰的網站 |
| `POST /api/session/renew` | 延長登入 |
| `DELETE /api/session` | 登出這個裝置，憑證立即失效 |
| `POST /api/session/end-all` | 登出所有裝置 |
| `POST /api/<群組>/<方法>` | 執行 usecase，內容為參數的 JSON 陣列 |
| `POST /api/realtime` | 取得即時通知的 `{ticket}`，1 分鐘內有效，登出後失效，只能使用一次；伺服器不支援時為 `null` |
| `GET /api/realtime?ticket=…` | 建立 WebSocket，來源需在 `PUBLIC_ORIGINS` 或 `ALLOWED_ORIGINS` |
| `GET /api/media/<檔案 ID>` | 讀取圖片、影片或錄音，支援 `Range` |
| `GET /api/media/<檔案 ID>?size=thumb` | 約 480 像素寬的縮圖；圖片沒有縮圖時回傳原圖，影片與錄音則為 404 |
| `POST /api/ai/titles` | `{description}` → `{titles}` |
| `POST /api/ai/polish` | `{text}` → `{text}` |
| `POST /api/ai/artworks/<作品 ID>` | 漫畫回傳 Vertex 原始內容；影片開始生成並回傳 `{started: true}` |
| `POST /api/ai/artworks/<作品 ID>/check` | 影片進度的 Vertex 原始內容；Google 已不保留結果時為 410 |

錯誤格式為 `{message, reason?}`，例如 ID 重複時為 409 與 `handle_taken`。所有 `POST` 都必須是 JSON，內容上限 256 KB。

## 帳號與隱私

- 使用者以隨機的 `id` 識別，公開名稱是 `handle`。`identities` 記錄登入方式，以 `provider` 與 `subject` 唯一，不以 Email 合併帳號。
- 匯入的使用者帶有待綁定的 Google 登入方式，第一次以相同且已驗證的 Email 登入時綁定。
- 確認年齡與條款的時間存在 `users.consented_at`，只給本人看。沒有這個時間的人無法登入：新使用者收到 `needs_terms`，匯入的使用者收到 `needs_consent`。
- Email 與 `id` 只出現在本人的資料。其他回應以 `author` 與 `is_mine` 表示作者與擁有者。
- 留言中的 `@handle` 以使用者 `id` 儲存，顯示時換成目前的 `handle`。
- 刪除帳號會一次移除所有內容，只留下登入方式的雜湊、使用者 `id`、已用次數與個人額度。重新註冊會接回同一個 `id`，額度不會重設。
- 刪除帳號後，對方保留私訊的文字，對話顯示為已關閉，附件不再提供。封鎖過這個人的紀錄會留下，重新註冊也不能繞過。
- 大頭照只接受 Google 的圖片網址，或帶有本人 `dreamerAvatar` 標記的 Drive 圖片。

## 登入與簽章

沒有登入憑證的請求視為訪客，不需簽章。只要帶有憑證，就必須同時通過憑證與 HMAC-SHA256 簽章；憑證失效時回傳 401。

| 標頭 | 內容 |
|---|---|
| `X-Date` | UTC 時間 ISO 8601，與伺服器相差 5 分鐘內有效 |
| `X-Nonce` | 每次請求不同的識別碼，重複即拒絕 |
| `X-Signature` | 以下字串的 HMAC-SHA256，小寫十六進位 |

```text
DREAMER-HMAC-SHA256
POST
/api/dreams/listAll
<X-Date>
<X-Nonce>
<請求內容的 SHA-256>
```

同網域使用 HttpOnly cookie。分開架設的網站在登入時傳 `bearer: true`，改用 `Authorization: Bearer`，來源需列在 `ALLOWED_ORIGINS`。登入有效 30 天。

登入前先取得 `nonce`，再把 `SHA-256(<伺服器來源>\n<nonce>)` 交給 Google 簽進 ID token。伺服器以 `PUBLIC_ORIGINS` 重算並比對，因此交給別的伺服器的 token 無法在這裡登入。

每個憑證記錄使用者的登入世代。登出所有裝置會進入下一個世代，舊憑證全部失效。

## 兩步驟驗證與通行密鑰

| 資料表 | 內容 |
|---|---|
| `securities` | 是否開啟、加密的驗證器密鑰與備用碼的雜湊，每人一列，第一次更改時建立 |
| `passkeys` | 通行密鑰的公鑰、計數與名稱 |

- 開啟後，`POST /api/session` 回傳 409、`needs_second_step` 與 10 分鐘內有效的 `ticket`，完成第二步才會建立登入。通行密鑰一定要求裝置驗證本人，單獨就算兩步。
- 更改前先以 `security/confirm` 確認本人，得到的 `confirmation` 10 分鐘內有效，只能用在同一次登入。開啟兩步驟驗證後，Google 不再算是確認，刪除帳號也要先確認。
- 開啟時會登出其他裝置並關閉即時通知的連線，只留下正在使用的登入。`outlived` 計數記錄它跨過幾個世代，因此不必更換憑證，回應遺失也不會被登出。
- `ticket`、`confirmation` 與登入憑證使用同一把金鑰簽章，但對象不同，不能互相代替。
- 每次更改方式都會替換 `securities` 的那一列，同時送出的更改只有一個成功，其他的重新讀取再試。移除最後一種方式時，兩步驟驗證在同一次寫入關閉。
- 驗證器密鑰以 AES-GCM 加密，金鑰由 `SESSION_SECRET` 推導，使用者 `id` 是附加資料。備用碼有 60 個隨機位元，只存 SHA-256。
- 每個 `ticket` 可試 5 次。每人每 15 分鐘最多錯 10 次驗證碼，每天最多 30 次，試之前先扣，正確時退回。通行密鑰和備用碼無法猜測，不受每人次數限制，因此別人亂試時本人仍能登入。
- 通行密鑰的 `challenge` 5 分鐘內有效，只能用一次，並綁定用途：登入、某張 `ticket`、某次登入的確認或新增。
- 只有本人能從 `security/read` 看到狀態。匯出資料時列出通行密鑰的名稱，不含任何密鑰。
- 驗證由 `@simplewebauthn/server` 執行，Worker 因此增加約 320 KB，壓縮後 90 KB。在 Node 24 測量，每次驗證的 CPU 時間平均約 1 至 3 毫秒，剛啟動的第一次約 15 至 30 毫秒。

## 防護

- 每分鐘上限：未登入時每個網路位址 300 次，登入與第二步合計 20 次，登入後每人 600 次，寫入 60 次，AI 10 次。Worker 使用 Cloudflare 的 Rate Limiting，沒有這項綁定時改在記憶體計算。
- 每人每天最多新增 100 個夢、200 則留言與 100 件作品，每個夢最多 30 件作品。
- 每人每天最多關注 100 次、封鎖 100 次、檢舉 20 次、傳送 1000 則訊息，其中寫給還沒接受的人最多 20 則。
- 網站的安全標頭在 `apps/api/_headers`。程式使用新的外部主機時，要同時加入 CSP，`headers.spec.ts` 會比對兩者。GitHub Pages 與 Android 沒有這些標頭；Cloudflare Pages 可連線到任何 HTTPS 伺服器。

## 主題

- 顏色只寫在 `apps/web/src/index.css` 的變數，`data-theme="light"` 換成淺色的值。`contrast.test.ts` 計算兩種主題的對比。
- 表單的回饋由 `index.css` 和 `shared/ui/motion/touch.ts` 統一提供：`touch.ts` 記下按的位置，墨跡、底線和選取都從那裡畫出來。新的按鈕類元件加上 `ink` 就有。表單的一列按鈕用 `actions`，手機上會填滿寬度。
- `public/theme.js` 在畫面出現前設定主題。它是獨立檔案，因為 CSP 不允許行內程式。
- 場景的淺色與深色是兩個 shader，用到時才編譯，切換主題不重建場景。
- 場景啟動時檢查是不是由 CPU 繪圖。是的話，或降到最低畫質仍連續延遲約 4 秒，就在這次造訪改畫靜止畫面，狀態在 `shared/ui/motion/calm.ts`。
- Android 的啟動畫面在 Android 12 以上跟隨 App 裡的選擇，較舊的版本跟隨系統。

## 圖片與影片

檔案存放在使用者自己的 Google Drive，由瀏覽器上傳。伺服器模式只分享給服務帳戶，Drive 模式不分享，由瀏覽器直接讀取。API 先確認作品可見，再把 Drive 的內容直接串流給瀏覽器。Vertex 的漫畫與影片也直接串流，伺服器不解析、不暫存，以符合 Cloudflare 免費方案每次請求 10 毫秒 CPU 的限制。

讀取媒體時 Drive 回答 404，伺服器會再問一次檔案資訊，兩次都是 404 才以 `Store.replace` 一次寫入作品的 `lost` 狀態、夢的私人設定與編輯紀錄。資料在這之間改變時不寫入。找不到與不能看的媒體都回傳 404 與 `gone`，瀏覽器收到後會更新畫面。

私訊的附件只給對話中的兩個人，寄件人收回訊息或刪除帳號後就不再提供。伺服器先向 Drive 確認檔案帶有寄件人的 `dreamerMessage` 標記，種類與大小也以 Drive 的回答為準。附件讀不到時不會更改任何夢。

只能看一次的照片在 `messages` 以 `once`、`opened_at` 與 `opened_by` 記錄。

- `messages.openOnce` 以 `Store.replace` 寫入 `opened_at`，兩台裝置同時打開時只有一台成功。每次打開都帶一個隨機的代碼，資料庫只存雜湊；沒收到回答時，60 秒內以同一個代碼可以再取得檔案位置。
- 打開後的 60 秒內只有收件人能讀取檔案，回應一律是 `no-store`。其他時間任何人都不能讀取，包括寄件人與縮圖。
- 檔案位置只出現在 `openOnce` 的回答，以及寄件人的 `messages.spentPhotos`。訊息、匯出與檢舉只有狀態或標記。
- 14 天沒有打開就過期。寄件人的瀏覽器在看完、過期或收回後刪除 Drive 的檔案，再以 `messages.forgetPhotos` 清除位置。伺服器向 Drive 確認檔案真的不在才清除，否則留到下次。其他訊息也使用的檔案不會交出去刪除。
- `GET /api/config` 的 `viewOnce` 表示伺服器支援這項功能。沒有這個欄位時，用戶端不能傳送這種照片，舊伺服器會把它當成一般照片。
- 收回的照片先移出對話，`thread_id` 是空字串，檔案刪除後才移除資料列。

自訂模式由瀏覽器直接呼叫 Vertex 或 Gemini API，使用者的 Google token 與金鑰不會送到伺服器。金鑰存在裝置的 IndexedDB，以 `x-goog-api-key` 標頭傳送。

## 關注、封鎖與私訊

| 資料表 | 內容 |
|---|---|
| `ties` | 兩人之間的關注與封鎖，每個方向一列 |
| `conversations` | 對話的狀態、未讀數與已讀位置，每人一列 |
| `messages` | 訊息內容與附件位置 |
| `reports` | 尚未處理的檢舉，附上被檢舉的訊息或留言的副本，處理後刪除 |

- 兩人的資料列一定同時存在、同時更新。每次寫入都以 `Store.replace` 確認資料沒有改變，否則重新讀取再試，所以同時傳訊息、接受與封鎖不會互相覆蓋。第一次建立時由唯一索引保證只有一組。
- 訊息時間在同一個對話中一定遞增，因此已讀與「刪除對話」只需要記錄一個時間。
- 重複的 `clientId` 回傳已傳送的訊息。
- 被封鎖的人查詢對方時，結果與 ID 不存在相同。原有的對話只顯示為已關閉。
- 拒絕訊息請求後，寄件人仍看到等待接受，也不會收到通知。
- 已離開的人以 `~` 開頭的代碼取代 `handle`，只能用來讀取或刪除那個對話。

即時通知由 `Inbox` 傳送，每人一個 Durable Object，閒置時休眠，不儲存任何內容。通知只有種類與對方的 `handle`，瀏覽器收到後再向 API 讀取。通知在回應之後才送出，失敗不影響訊息。Node 伺服器沒有這項功能，由瀏覽器定時查詢。

Google Drive 模式沒有這些功能，日記試算表也不會建立這些工作表。

## 夢友

| 資料表 | 內容 |
|---|---|
| `matchProfiles` | 加入時填寫的資料，以及公開夢境的意象與向量摘要，每人一列 |
| `matchTraits` | 每個公開夢境的意象與向量，每人最多 10 個較新的夢 |
| `matchLists` | 當天的推薦 |
| `matches` | 略過、邀請與匿名聊天，每人一列，兩人的 `code` 相同 |

- 匿名聊天的訊息存在 `messages`，以 `code` 作為 `thread_id`。認出彼此後建立同一個 `thread_id` 的對話；兩人已有對話時，把訊息複製過去。
- 每個階段可以看到的內容只在 `matching.ts` 的 `viewAll` 決定，還沒到的階段不讀取也不回傳。代號與圖案來自每次配對的隨機碼。
- `fits` 記錄「想交朋友或發展感情、自己的性別、想認識的性別」。兩人的組合必須在同一種意願上互相符合，這個欄位只回傳給本人。
- 被略過或封鎖的人邀請時，只會看到等待中。封鎖帳號不會結束匿名聊天，否則就能試出對方是誰；認出彼此時才會因此結束。
- 夢改為私人或刪除時，在同一次寫入移除 `matchTraits`。聊天中的夢每次都重新確認仍是公開的。
- 沒有排程。七天沒有訊息的聊天在讀取時就視為已結束。

加入的人的公開夢境在回應之後交給 Workers AI 的 `bge-m3`，1024 個數字只留下正負號，存成 256 個十六進位字元，以不同的位元數比較。失敗時由下次開啟夢友頁重試。全站每日最多送出 250 萬字，約用掉每日 10,000 個免費 neurons 的四成。Node 伺服器沒有 Workers AI，只比較意象。

分數為內容 60、共同意象 25、日期相近 15，愈少見的意象分數愈高。一次 SQL 查詢找出最多 500 位符合條件的人，先以每人的摘要選出 20 位，再逐一比較夢境。在 Node 24 測量 500 位、每人 10 個夢，包含解析資料列，CPU 時間的中位數約 4 毫秒，剛啟動的第一次約 11 毫秒。

## 額度

`artworks.begin` 先檢查額度，作品交給 Vertex 前由 `artworks.claim` 一次扣除個人的日額度、月額度與全站的日額度、月額度，任何一項不足就全部不扣。每件作品只會向 Vertex 要求生成一次；Vertex 拒絕時會退回額度。取標題與潤飾合計每人每日 20 次，同時計入全站日／月上限。

次數由 `Counters` 以單一 SQL 敘述增加，同時送出的請求不會超過上限。請求識別碼、登入狀態與每日新增次數也使用同一張 `counters` 資料表，過期的紀錄會在寫入時清除。

## 廣告

`features/ads/ads.ts` 的 `AdSource` 決定每個版位放什麼，更換時只改 `adSource`。回傳 `null` 的版位不顯示。

| 種類 | 用途 |
|---|---|
| `card` | 自己洽談的廣告，由夢貘繪製。圖片要放在同一個網站 |
| `frame` | 廣告聯播網，只用在動態。`mount` 把廣告放進預留的位置，並回傳移除的方法 |

目前的來源是 `recruiting`。接上 Google 前，要先把 CSP 改成每次回應使用新的 nonce，並更新隱私權聲明與取得同意的流程。

## 資料表變更

已上線的 migration 不可修改。變更時在 `packages/storage/src/sql/migrations.ts` 加入新的一項，再到 `apps/api` 執行 `npm run migrations` 產生檔案。

## 新增儲存方式

實作 `packages/core/src/ports/store.ts` 的 `Store`，並加入 `packages/storage/test` 的共用測試。
