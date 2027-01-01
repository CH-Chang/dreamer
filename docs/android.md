# 原生 Android App

`apps/android` 是以 Kotlin 撰寫的原生畫面，直接呼叫[伺服器的 API](architecture.md#api)。它也包著[網頁版](mobile.md)，兩種介面發行成同一個 App。

## 原生版與網頁版

第一次開啟時選擇介面，之後直接進入上次選的那個，也可以在「設定 → 資料」切換。

- 登入狀態共用：登入與簽章金鑰只存在原生的這一側，網頁版透過 `DeviceSession` 外掛讀取登入狀態，並請它簽章。連線到其他伺服器時，網頁版自己保存登入狀態。
- 外觀、草稿與自訂 AI 金鑰各自保存。
- 從只有網頁版的舊版更新時，舊的簽章金鑰無法取出，改用原生版需要重新登入一次。
- 分享連結會開啟目前選的介面。
- 連線方式各自選擇。Google Drive 模式要在兩邊各登入一次。

| 用途 | 選擇 |
|---|---|
| 畫面 | Jetpack Compose Foundation、Navigation 3，不使用 Material |
| 非同步與狀態 | Coroutines、Flow |
| 依賴注入 | Hilt |
| 連線 | OkHttp、kotlinx.serialization |
| 分頁、圖片與影片 | Paging 3、Coil、Media3 |
| 登入 | Credential Manager |

## 模組

| 位置 | 內容 |
|---|---|
| `app` | 導覽、依賴的組裝 |
| `core/data` | API、簽章、登入狀態、即時通知與 repository |
| `core/engraving` | 版畫：天空、地景、夢貘、封面與流動的光 |
| `core/ui` | 夢貘的設計系統：配色、字級、按鈕、欄位、表單與圖示 |
| `core/social` | 夢牆、廣告、影片播放、關注與檢舉 |
| `feature/*` | 一個功能一個模組，彼此不相依 |
| `web` | 網頁版，原始碼在 `apps/mobile/android/app` |
| `build-logic` | 共用的 Gradle 設定 |

```text
畫面 → ViewModel → repository → Api → 伺服器，或 Diary → 使用者的 Google 試算表
畫面 ← StateFlow ← Flow
```

- `Api` 依 `ConnectionStore` 的模式，把同一個呼叫送往伺服器或 `Diary`。`Diary` 執行和 `packages/core` 相同的規則，兩個版本讀寫同一份試算表「夢貘日記」。
- 寫入成功後 repository 更新版本，正在看的畫面自動重新讀取。
- 簽章金鑰放進 Android Keystore 後無法取出。每個送往伺服器的請求都由 `SigningInterceptor` 簽章。

## 畫面與效能

- 版畫的幾何與亂數和網頁的 `shared/engraving` 相同，同一個夢在兩邊刻出同一張封面。
- 每張版畫只在背景刻一次，存成點陣圖後由 GPU 合成。夢貘的呼吸是圖層縮放，只有流動的光逐格重畫，約每秒 30 格；離開畫面或設定為減少動態時停止。
- 動畫的值只在繪製階段讀取，不觸發重組。

## 開發

需要 JDK 21 與 Android SDK 37.1。在根目錄執行過 `npm install` 後，先把網頁同步進來，見[手機 App](mobile.md#建置)；沒有同步時，App 內的網頁版是空的。

```sh
./gradlew testDebugUnitTest
./gradlew lintDebug
./gradlew assembleDebug -Pdreamer.server=https://example.com
```

`JournalTest` 在裝置上走完登入、寫夢、留言與刪除，連線到 E2E 的假伺服器：

```sh
node --import tsx e2e/server.ts
adb reverse tcp:4310 tcp:4310
./gradlew connectedDebugAndroidTest -Pdreamer.server=http://localhost:4310
```

第一行在 `apps/web` 執行。

## 和網頁版的差異

- 分享使用 Android 的分享選單，沒有逐一列出各平台的按鈕。
- 系統分不出「關掉詢問」與「永久拒絕」麥克風，兩者都會引導到系統設定。
- 版畫的模糊效果需要 Android 12 以上。
- Android 9 以下，下載作品改為開啟分享選單。
- 追蹤者名單開著時不會即時更新，重新進入才會；個人頁上的數字會即時更新。
