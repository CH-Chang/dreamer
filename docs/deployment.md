# 部署

| 網站 | 網址 | 部署方式 | 連線方式 |
|---|---|---|---|
| Worker，網站與 API | `https://dreamer.0000886.xyz` | `worker.yml`，推送改動到 `main`、手動或 `npm run deploy:worker` | 本身就是伺服器 |
| GitHub Pages | `https://ch-chang.github.io/dreamer/` | `pages.yml`，推送網頁改動到 `main` 或手動 | 可選伺服器或 Google Drive |
| Cloudflare Pages | 建立專案時顯示的 `pages.dev` 網址 | `npm run deploy:pages` | 可選伺服器或 Google Drive |
| Android App | GitHub Releases | `apk.yml`，推送 `v*` 標籤或手動 | 可選伺服器或 Google Drive |

Cloudflare Worker 由 `worker.yml` 使用 `CLOUDFLARE_API_TOKEN` 自動部署，也可從已登入 wrangler 的電腦手動執行 `npm run deploy:worker`。`ci.yml` 只檢查，不部署。

以下依序完成。指令使用 PowerShell，先在專案根目錄執行 `npm ci`。

## 1. Google Cloud

在專案 `dreamer-501605` 操作。

1. 啟用 Vertex AI API、Google Drive API 與 Google Sheets API。Vertex 需要專案已連結帳單。
2. 在 OAuth 同意畫面填入應用程式名稱與聯絡信箱，授權網域加入 `0000886.xyz`。
3. 加入範圍 `drive.file`。要讓使用者以自己的專案產生 AI 作品時，再加入 `cloud-platform`；它屬於敏感範圍，未經 Google 驗證時會顯示警告並限制使用人數。
4. 停在「測試中」時，只有測試使用者能授權。對外開放前改為「實際運作中」。

### 網頁用戶端

打開「網頁應用程式」用戶端 `931072805115-92s5rot2jqavlrcoukpk1tqt8o2bslv1`，確認它屬於這個專案。「已授權的 JavaScript 來源」填入：

- `https://dreamer.0000886.xyz`
- `https://ch-chang.github.io`
- 步驟 3 取得的 Cloudflare Pages 網址
- `http://localhost` 與 `http://localhost:5173`，只有本機開發需要

來源不含路徑，結尾沒有斜線。「已授權的重新導向 URI」留空，登入與授權都使用彈出視窗。不需要 Client Secret。

### Android 用戶端

每把簽章金鑰各建立一個「Android」用戶端，套件名稱都是 `app.dreamer.journal`，沒有來源或重新導向設定。用戶端 ID 不必填在任何地方，App 登入時仍使用網頁用戶端 ID。

| 金鑰 | SHA-1 來源 |
|---|---|
| 正式金鑰 | `6C:D6:CC:E0:CD:0A:B1:B3:55:80:C9:D6:AE:7D:7B:37:01:F7:27:81` |
| 本機 debug，選用 | `keytool -list -v -keystore "$HOME\.android\debug.keystore" -alias androiddebugkey -storepass android` |
| Play 應用程式簽署，上架時才需要 | Play 管理中心 |

### 服務帳戶

1. 建立服務帳戶，授予「Vertex AI 使用者」`roles/aiplatform.user`。
2. 建立 JSON 金鑰並下載，步驟 6 會用到。它等同密碼，不可放進 repo、網頁或 GitHub。
3. 不需授予任何 Drive 角色。伺服器模式中，使用者上傳的圖片與影片存在自己的 Drive，並只分享給服務帳戶的 Email，服務帳戶以唯讀方式轉送給有權限觀看的人。更換成另一個服務帳戶會讀不到所有舊作品，它們會在被觀看時標記為遺失，夢也會改為私人，所以只更換金鑰，不要更換帳戶。

## 2. D1 與舊資料

```sh
cd apps/api
npx wrangler login
npx wrangler d1 create dreamer
```

詢問是否自動加入設定時選否，把顯示的 `database_id` 填入 `apps/api/wrangler.jsonc`，取代全為 0 的值。接著建立資料表：

```sh
npx wrangler d1 migrations apply dreamer --remote
```

從舊試算表搬移資料必須在開放網站前完成。再次匯入會覆寫主鍵相同的資料，使用者之後的修改會遺失，但帳號與登入方式保持不變。資料來源二選一：

```sh
# 每張工作表下載成 CSV，放在同一個資料夾
npm run import:sheets -- --csv <資料夾> --out dreamer.import.sql

# 或把試算表以檢視者身分分享給服務帳戶
npm run import:sheets -- --spreadsheet <試算表 ID> --key <金鑰.json> --out dreamer.import.sql
```

確認顯示的筆數與警告後匯入：

```sh
npx wrangler d1 execute dreamer --remote --file dreamer.import.sql
```

匯入檔含有私人夢境，完成後請刪除，也不可提交。既有的圖片與影片仍在原本的 Drive，由擁有者把資料夾以檢視者身分分享給服務帳戶。

## 3. Cloudflare Pages 專案

```sh
npx wrangler pages project create dreamer --production-branch main
```

`https://dreamer.pages.dev` 已被其他人使用，不可加入任何允許清單。Cloudflare 會分配類似 `dreamer-xxx.pages.dev` 的網址，把實際網址加到兩個地方：

- `apps/api/wrangler.jsonc` 的 `ALLOWED_ORIGINS`，以逗號分隔
- 步驟 1 網頁用戶端的 JavaScript 來源

`ALLOWED_ORIGINS` 已包含 GitHub Pages、Android 的 `https://localhost` 與 iOS 的 `capacitor://localhost`。Worker 自己的網址不需要加入。

## 4. Android 簽章金鑰

已完成。金鑰與密碼存放在 repo 以外的資料夾，請另外備份，遺失就無法更新已安裝的 App。

## 5. GitHub 設定

以下已設定完成：

| 名稱 | 類型 | 內容 |
|---|---|---|
| `ANDROID_KEYSTORE_BASE64` | Secret | PKCS12 金鑰的 Base64，別名 `dreamer` |
| `ANDROID_KEYSTORE_PASSWORD` | Secret | 金鑰密碼 |
| `CLOUDFLARE_API_TOKEN` | Secret | 部署 Cloudflare Worker 與執行 D1 migrations 用的 API Token |
| `GOOGLE_CLIENT_ID` | Variable | 網頁用戶端 ID |
| `API_URL` | Variable | 預先填入的伺服器，也是 App 分享連結的網址 |

GitHub Pages 目前由 `gh-pages` 分支發佈，需要切換：

1. Settings → Pages → Source 改為 GitHub Actions。
2. Settings → Environments → `github-pages` → Deployment branches 加入 `main`，目前只允許 `gh-pages`。

## 6. 首次部署

1. 確認 `0000886.xyz` 與 Worker 在同一個 Cloudflare 帳號。部署會自動建立 `dreamer.0000886.xyz` 的 DNS 與憑證，請勿事先建立同名紀錄。
2. 在根目錄部署 Worker。它會建置網頁、更新 D1 資料表並部署：

   ```sh
   npm run deploy:worker
   ```

3. 在 `apps/api` 設定 Worker secret，立即生效。設定完成前 API 會回傳錯誤：

   ```sh
   node -e "console.log(crypto.randomBytes(32).toString('hex'))" | npx wrangler secret put SESSION_SECRET
   Get-Content <金鑰.json> -Raw | npx wrangler secret put GOOGLE_SERVICE_ACCOUNT
   ```

4. 打開 `https://dreamer.0000886.xyz/api/config`，應顯示用戶端 ID 與服務帳戶 Email。
5. 在根目錄執行 `npm run deploy:pages`。伺服器網址與用戶端 ID 取自 `apps/api/wrangler.jsonc`。
6. 把修改推送到 `main`，GitHub Pages 會自動發佈。
7. 推送 `v1.0.0` 這類標籤，或手動執行 APK 流程，此時版本為 `v1.0.<執行編號>`。
8. 打開 `https://dreamer.0000886.xyz/.well-known/assetlinks.json`，應顯示 `app.dreamer.journal` 與憑證。App 要靠它才能使用通行密鑰。
9. 在每個網站與 App 分別測試伺服器與 Google Drive 模式。

更新時再次執行 `npm run deploy:worker` 與 `npm run deploy:pages`。

debug APK 每次使用不同的金鑰，無法登入 Google，也不能更新已安裝的正式版。

| Worker 設定 | 位置 | 內容 |
|---|---|---|
| `SESSION_SECRET` | Worker secret | 至少 32 個字元的隨機字串。更換會登出所有人，已設定的驗證器 App 也會失效，只能改用通行密鑰或備用碼登入 |
| `GOOGLE_SERVICE_ACCOUNT` | Worker secret | 服務帳戶金鑰 JSON 全文 |
| `GOOGLE_CLIENT_IDS` | `wrangler.jsonc` | 允許登入的用戶端 ID，以逗號分隔，網頁使用第一個 |
| `GCP_PROJECT_ID` | `wrangler.jsonc` | 呼叫 Vertex 的專案 |
| `PUBLIC_ORIGINS` | `wrangler.jsonc` | 使用者連線到這個伺服器的來源，以逗號分隔，不含路徑。與實際網址不同時無法登入。通行密鑰綁定第一個來源的主機名稱，更換後原有的通行密鑰全部失效 |
| `ALLOWED_ORIGINS` | `wrangler.jsonc` | 可連線到 API 的其他網站與 App |
| `ANDROID_CERTIFICATES` | `wrangler.jsonc` | 可以使用通行密鑰的 App 簽章憑證，SHA-256 十六進位，以逗號分隔。上架 Google Play 後加入 Play 的簽署憑證 |
| `SPREADSHEET_ID` | Worker secret，選用 | 改用 Google Sheets 儲存 |

`ratelimits` 是 Cloudflare 的 Rate Limiting 綁定。官方文件沒有寫明免費方案能不能使用；部署因此失敗時，把它從 `wrangler.jsonc` 移除，API 會改在記憶體計算。

免費方案每日有 10 萬次 Worker 請求，每次 10 毫秒 CPU。D1 每日可讀 500 萬列、寫入 10 萬列。不需要 R2。

夢友使用 Workers AI 比較夢境，由 `wrangler.jsonc` 的 `ai` 綁定，不需要金鑰。免費方案每日有 10,000 個 neurons，用完時呼叫會失敗，不會收費，配對改為只比較意象。`wrangler dev` 也會連到 Cloudflare 並使用這個額度。依據：[計價](https://developers.cloudflare.com/workers-ai/platform/pricing/)。

即時通知使用 Durable Object `Inbox`，第一次部署時依 `wrangler.jsonc` 的 `migrations` 自動建立，不需要其他設定。已部署的 `tag` 不可修改。免費方案每日另有 10 萬次 Durable Object 請求，收到的 WebSocket 訊息每 20 則算 1 次，休眠的連線不計時間。從設定移除 `durable_objects` 的綁定時，瀏覽器會改為定時查詢。依據：[計價](https://developers.cloudflare.com/durable-objects/platform/pricing/)、[WebSocket](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)。

## 7. 第一位管理員

管理員可以調整 AI 額度上限與選擇模型。身分只能直接在資料庫設定，沒有任何 API 可以更改。從試算表匯入的管理員會保留身分與個人額度，不需要這一步。

先讓該使用者登入一次，再到 `apps/api` 執行，把 `<handle>` 換成個人頁上的 ID，小寫且不含 `@`：

```sh
npx wrangler d1 execute dreamer --remote --command "UPDATE users SET role = 'admin' WHERE handle = '<handle>'"
```

重新整理頁面即可生效。把 `admin` 換成 `user` 即可取消。使用 Google Sheets 儲存時，直接修改 `users` 工作表的 `role` 欄位。

## 8. AI 模型

管理員在「管理」頁的「AI 模型」分別選擇文字、漫畫與影片的模型和選項，之後開始的生成立即套用，不需要重新部署。已開始的影片仍以原本的模型完成。使用自己帳號的人也套用這個選擇；Google Drive 模式沒有管理員，由使用者在設定中選擇。

| 用途 | 可選模型 | Google 端點 |
|---|---|---|
| 文字 | Gemini 3.5 Flash、3.8 Flash、3.5 Flash-Lite、3.1 Flash-Lite | `global` |
| 漫畫 | Nano Banana 2、3、2.1、Pro、2 Lite | `global` |
| 影片 | Veo 3.1 Fast、Veo 3.1 | `us-central1` |
| 影片 | Gemini Omni 1.2 Flash | `global` |

每個模型的端點固定，不需要設定區域。清單在 `packages/core/src/domain/models.ts`，只收錄正式版模型。

- 使用 Gemini API 金鑰時，端點是 `generativelanguage.googleapis.com`，可選 Gemini 3.8 Flash、3.5 Flash-Lite、3.1 Flash-Lite、所有漫畫模型與 Omni，不能使用 Veo。
- 影片直接在回應中傳回，不需要 Cloud Storage。
- Omni 在背景製作，Google 會保留提示詞與影片最多 7 天。專案若停用互動儲存，只能使用 Veo。
- 兩個 Veo 模型最早在 2027 年 5 月 4 日停用，屆時請改選 Omni。
- 模型停用或專案沒有權限時，管理員會看到原因，其他人只會看到暫時無法使用。

依據：[模型版本](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/model-versions)、[圖片](https://docs.cloud.google.com/gemini/platform/models/capabilities/image-generation)、[影片](https://docs.cloud.google.com/gemini-enterprise-agent-platform/models/video/generate-videos-from-text)、[Interactions API](https://docs.cloud.google.com/gemini-enterprise-agent-platform/reference/models/interactions-api)、[Gemini API 金鑰](https://aistudio.google.com/docs/api-key)、[Gemini API 價格](https://aistudio.google.com/docs/pricing)、[Gemini API 條款](https://aistudio.google.com/docs/terms)。

## 本機測試 Worker

在根目錄執行 `npm run build:web`，再到 `apps/api` 把 `.dev.vars.example` 複製為 `.dev.vars` 並填寫，執行：

```sh
npx wrangler d1 migrations apply dreamer --local
npm run dev:worker
```

## Docker

在 `apps/api/.env` 填入步驟 6 表格的設定，金鑰 JSON 以單引號包住，再執行：

```sh
docker compose -f apps/api/docker-compose.yml up -d --build
```

Docker 沒有即時通知，私訊由瀏覽器定時查詢。

服務位於 `http://localhost:3001`，使用其他網址時設定 `PUBLIC_ORIGINS`。SQLite 存放在 `app_data` volume。正式使用需在前方加上 HTTPS，否則登入 cookie 無法使用；`localhost` 除外。

匯入舊資料時，先依步驟 2 產生匯入檔：

```sh
docker compose cp dreamer.import.sql app:/tmp/import.sql
docker compose exec app node -e "new (require('node:sqlite').DatabaseSync)(process.env.SQLITE_PATH).exec(require('node:fs').readFileSync('/tmp/import.sql','utf8'))"
```

設定管理員，顯示 `1` 表示成功：

```sh
docker compose exec app node -e "console.log(new (require('node:sqlite').DatabaseSync)(process.env.SQLITE_PATH).prepare('UPDATE users SET role = ? WHERE handle = ?').run('admin', '<handle>').changes)"
```

## 以 Google Sheets 儲存

把試算表以編輯者身分分享給服務帳戶，再設定 `SPREADSHEET_ID`。舊試算表可直接使用：缺少的欄位加在最後，原有使用者以 Email 作為 `id`，`email` 欄位在其他工作表存放使用者 `id`。多個 Worker 請求同時寫入時，試算表無法保證 ID 不重複。額度次數、登入狀態與請求重送的防護仍存在 D1 或 SQLite。適合少量使用者與 Docker；Worker 每次請求都要讀取整份試算表，資料量大時可能超過免費方案的 CPU 限制。
