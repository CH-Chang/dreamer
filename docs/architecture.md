# 架構

| 位置 | 內容 |
|---|---|
| `packages/core/src/domain` | 資料型別、輸入驗證、額度計算、AI 提示詞與 Vertex 請求格式 |
| `packages/core/src/usecases` | 夢境、作品、留言、類別、使用者的操作與權限 |
| `packages/core/src/ports` | `Store` 與 `NonceGuard` 介面 |
| `packages/core/src/signing` | 請求簽章，瀏覽器與 API 共用 |
| `packages/storage/src` | `memory`、`sql` 的 D1 與 SQLite、`google-sheets` |
| `apps/api` | Hono API，`worker.ts` 與 `node.ts` 共用 `app.ts` |
| `apps/web` | 網頁，也是 App 的畫面 |
| `apps/mobile` | 以 Capacitor 包裝的 Android App，見[手機 App](mobile.md) |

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
| `POST /api/session` | `{provider, credential}` 登入，目前只有 `google`；尚未確認年滿 18 歲並同意條款時，需帶 `acceptedTerms: true`，新使用者可帶 `handle` |
| `POST /api/session/renew` | 延長登入 |
| `DELETE /api/session` | 清除登入 cookie |
| `POST /api/<群組>/<方法>` | 執行 usecase，內容為參數的 JSON 陣列 |
| `GET /api/media/<檔案 ID>` | 讀取圖片或影片，支援 `Range` |
| `GET /api/media/<檔案 ID>?size=thumb` | 約 480 像素寬的縮圖；圖片沒有縮圖時回傳原圖，影片則為 404 |
| `POST /api/ai/titles` | `{description}` → `{titles}` |
| `POST /api/ai/polish` | `{text}` → `{text}` |
| `POST /api/ai/artworks/<作品 ID>` | 漫畫回傳 Vertex 原始內容；影片開始生成並回傳 `{started: true}` |
| `POST /api/ai/artworks/<作品 ID>/check` | 影片進度的 Vertex 原始內容 |

錯誤格式為 `{message, reason?}`，例如 ID 重複時為 409 與 `handle_taken`。所有 `POST` 都必須是 JSON，內容上限 256 KB。

## 帳號與隱私

- 使用者以隨機的 `id` 識別，公開名稱是 `handle`。`identities` 記錄登入方式，以 `provider` 與 `subject` 唯一，不以 Email 合併帳號。
- 匯入的使用者帶有待綁定的 Google 登入方式，第一次以相同且已驗證的 Email 登入時綁定。
- 確認年齡與條款的時間存在 `users.consented_at`，只給本人看。沒有這個時間的人無法登入：新使用者收到 `needs_terms`，匯入的使用者收到 `needs_consent`。
- Email 與 `id` 只出現在本人的資料。其他回應以 `author` 與 `is_mine` 表示作者與擁有者。
- 留言中的 `@handle` 以使用者 `id` 儲存，顯示時換成目前的 `handle`。
- 刪除帳號會一次移除所有資料。當月已計額度的作品只留下登入方式的雜湊，重新註冊不會重設作品額度。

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

同網域使用 HttpOnly cookie。分開架設的網站在登入時傳 `bearer: true`，改用 `Authorization: Bearer`，來源需列在 `ALLOWED_ORIGINS`。登入有效 30 天。ID token 含有 `nonce` 時，登入需附上原始的 `nonce`。

## 圖片與影片

檔案存放在使用者自己的 Google Drive，由瀏覽器上傳。伺服器模式只分享給服務帳戶，Drive 模式不分享，由瀏覽器直接讀取。API 先確認作品可見，再把 Drive 的內容直接串流給瀏覽器。Vertex 的漫畫與影片也直接串流，伺服器不解析、不暫存，以符合 Cloudflare 免費方案每次請求 10 毫秒 CPU 的限制。

自訂模式由瀏覽器直接呼叫 Vertex 或 Gemini API，使用者的 Google token 與金鑰不會送到伺服器。金鑰存在裝置的 IndexedDB，以 `x-goog-api-key` 標頭傳送。

## 額度

漫畫與影片的額度由 `artworks.begin` 檢查。每件作品只會向 Vertex 要求生成一次；Vertex 拒絕時會退回額度。

取標題與潤飾合計每人每日 20 次，於台北時間午夜重置。次數記錄在 `nonces` 資料表，不需另建資料表。

## 新增儲存方式

實作 `packages/core/src/ports/store.ts` 的 `Store`，並加入 `packages/storage/test` 的共用測試。
