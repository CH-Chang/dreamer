# 夢貘 Dreamer

記錄夢境的日記。寫下夢、分好類別，再用 AI 畫成漫畫或拍成短片，並決定要公開或只留給自己。可以在瀏覽器或 Android App 使用，也可以不架設伺服器，只把資料存在自己的 Google Drive。

## 開始

需要 Node 24。

```sh
npm ci
```

在 `apps/api/.env` 填入[部署](docs/deployment.md#6-首次部署)表格中的 `GOOGLE_CLIENT_IDS`、`SESSION_SECRET`、`GOOGLE_SERVICE_ACCOUNT` 與 `GCP_PROJECT_ID`，並設定 `PUBLIC_ORIGINS=http://localhost:5173`，再分別在兩個終端機執行：

```sh
npm run dev:api
npm run dev:web
```

打開 `http://localhost:5173`。資料存在 `apps/api/data` 的 SQLite。

## 檢查與測試

```sh
npm run build:packages
npx tsc -b apps/web
npx oxlint
npm run test:packages
npm run test:web
```

E2E 使用假的 Google 服務，不會連到真實帳號：

```sh
npm run build:e2e -w @dreamer/web
npm run test:e2e
```

## 文件

- [功能](docs/features.md)
- [測試範圍](docs/testing.md)
- [架構](docs/architecture.md)
- [決策紀錄](docs/decisions.md)
- [部署](docs/deployment.md)
- [手機 App](docs/mobile.md)
- [原生 Android App](docs/android.md)
