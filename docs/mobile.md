# 手機 App

`apps/mobile` 以 Capacitor 9 把 `apps/web` 的建置結果包成 App 裡的網頁版。Android 的 App 由 `apps/android` 產生，見[原生 Android App](android.md)。網頁與 App 共用同一份程式，只有 `apps/web/src/platform/native` 會使用 Capacitor 外掛。

## 上架前必須決定

`capacitor.config.ts` 的 `appId` 目前是暫定的 `app.dreamer.journal`。第一次上架後就不能再更改。要改名時，以下位置需一致：

- `capacitor.config.ts` 的 `appId`
- `apps/android/app/build.gradle.kts` 的 `applicationId`
- Google Cloud 的 Android 用戶端

## 連線方式

第一次開啟時選擇「連線到伺服器」或「Google Drive」，之後可在設定更換。Google Drive 模式不需要伺服器，資料存在使用者自己的試算表「夢貘日記」。

## 建置

需要 Node 24、JDK 21，以及含 `platforms;android-37.1` 的 Android SDK。以 `JAVA_HOME` 與 `ANDROID_HOME` 指定位置，把 `apps/mobile/.env.example` 複製成 `.env` 並填寫：

| 變數 | 內容 |
|---|---|
| `VITE_API_BASE_URL` | 預先填入的伺服器網址，必須是 `https`，例如 `https://dreamer.0000886.xyz` |
| `VITE_SITE_URL` | 公開網站網址，用於分享連結與開啟 App |
| `VITE_GOOGLE_CLIENT_ID` | Google 的「網頁應用程式」用戶端 ID |
| `VITE_GOOGLE_IOS_CLIENT_ID` | iOS 用戶端 ID，只有 iOS 需要 |

```bash
npm run sync -w @dreamer/mobile     # 建置網頁並同步到 apps/android
npm run apk -w @dreamer/mobile      # 另外產生 debug APK
npm run bundle -w @dreamer/mobile   # 另外產生上架用的 AAB
```

產出的檔案在 `apps/android/app/build/outputs`。

這些值會放進 App，任何人都能讀到，因此不可填入密鑰。

## Google 設定

1. 建立「網頁應用程式」用戶端，填入 `VITE_GOOGLE_CLIENT_ID`，並放在 API `GOOGLE_CLIENT_IDS` 的第一個。
2. 建立「Android」用戶端，填入套件名稱與簽章的 SHA-1。debug、上傳金鑰與 Play 應用程式簽署金鑰各需要一個。這個 ID 不必填在任何地方。
3. 在同意畫面加入 `drive.file`；自訂 AI 模式另外需要 `cloud-platform`。

取得 debug 簽章：

```bash
keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey -storepass android
```

登入使用 `@capgo/capacitor-social-login`，日後加入 Facebook 時，在 `capacitor.config.ts` 開啟該供應商即可。Drive 授權由 `GoogleAccessPlugin` 另外處理，因此與登入方式無關，也可以使用不同的 Google 帳號。

## API 設定

App 的來源固定如下，需加入 API 的 `ALLOWED_ORIGINS`：

- Android：`https://localhost`
- iOS：`capacitor://localhost`

## 返回鍵

返回鍵與返回手勢依序處理：

1. 離開全螢幕影片，或關閉最上層的視窗、選單
2. 在日曆或未登入的首頁，詢問是否離開
3. 在其他主要分頁，直接回到日曆，不會倒退先前切換過的分頁
4. 在分頁內開啟的頁面，回到上一頁；沒有上一頁時回到日曆

新的浮層以 `useBackLayer(open, close, surface?)` 加入。傳入 `surface` 時，Android 14 以上會隨手勢縮小該元素。

## 麥克風與語音輸入

Android 的 WebView 沒有可用的 Web Speech API，因此 App 由 `SpeechPlugin` 使用手機的語音服務，網頁則使用瀏覽器內建的辨識。兩者都由 `apps/web/src/platform/speech.ts` 呼叫。

- `RECORD_AUDIO` 是 App 唯一需要詢問的權限。選好連線方式後說明一次，略過的人在第一次按下麥克風時才會被詢問。
- 永久拒絕後可從麥克風按鈕或設定頁開啟系統設定，回到 App 時會重新檢查。
- 每說完一段就重新開始聆聽，直到按下停止。App 進入背景時立即停止，已辨識的文字會保留。
- 手機沒有語音服務時不顯示麥克風按鈕，也不會詢問權限。

私訊的錄音使用 WebView 的 `MediaRecorder`。Capacitor 在網頁要求麥克風時會同時要求 `RECORD_AUDIO` 與 `MODIFY_AUDIO_SETTINGS`，缺少任何一個都會拒絕，因此兩者都要寫在 `AndroidManifest.xml`。`MODIFY_AUDIO_SETTINGS` 不會詢問使用者。語音輸入與錄音由 `platform/microphone-use.ts` 輪流使用麥克風。

錄音優先存成 AAC，瀏覽器不支援時改用 WebM Opus。較舊的 Safari 可能無法播放 WebM，會改為提供下載。

在 Play 管理中心填寫資料安全性時，需說明 App 會使用麥克風，語音輸入由系統的語音服務處理聲音，私訊的錄音會上傳到使用者的 Google Drive。

iOS 需要另寫 Swift 版的 `SpeechPlugin`，並在 `Info.plist` 加入 `NSMicrophoneUsageDescription` 和 `NSSpeechRecognitionUsageDescription`。

## 通行密鑰

`PasskeysPlugin` 以 Credential Manager 建立與使用通行密鑰，選項與結果都是 WebAuthn 的 JSON，原樣傳遞。需要 Android 9 以上；Android 13 以下另外需要 Google Play 服務。手機不支援時 `isAvailable()` 回傳 `available: false`。

| 錯誤代碼 | 意義 |
|---|---|
| `CANCELLED` | 使用者取消，或被新的要求取代 |
| `NOT_FOUND` | 手機上沒有可用的通行密鑰 |
| `INVALID` | 選項或結果的格式錯誤 |
| 其他 | Credential Manager 的錯誤類型，以 `TYPE_INVALID_STATE_ERROR` 結尾表示已經建立過 |

網站以 `/.well-known/assetlinks.json` 認可 App，格式見下方的「以網站連結開啟 App」。App 的 `asset_statements` 由 `VITE_SITE_URL` 產生，因此這個網址的主機名稱必須與 RP ID 相同。簽章的 SHA-256 不在清單上時，例如 debug APK，手機會拒絕要求。

## 防止螢幕截圖

`ScreenshotsPlugin` 以 `FLAG_SECURE` 阻擋截圖、錄影與螢幕分享，並隱藏最近使用的應用程式中的預覽。預設關閉，設定存在手機上，`WebActivity` 在載入頁面前套用。

顯示只能看一次的照片時，以 `cover()` 暫時阻擋，不受設定影響，也不更改設定；`uncover()` 恢復為設定的狀態。重新載入頁面或重新建立畫面時自動恢復。

網頁內的視窗與選單都在同一個 Android 視窗內，因此一併受到保護。鍵盤、選取文字的工具列，以及 Google 登入、通行密鑰、分享與選擇檔案的畫面是另外的視窗，不受保護。日後加入原生的 `Dialog` 時，需另外為它的視窗設定 `FLAG_SECURE`。

## 以網站連結開啟 App

`VITE_SITE_URL` 的網站需提供 `/.well-known/assetlinks.json`：

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls", "delegate_permission/common.get_login_creds"],
    "target": {
      "namespace": "android_app",
      "package_name": "app.dreamer.journal",
      "sha256_cert_fingerprints": ["<簽章的 SHA-256>"]
    }
  }
]
```

通行密鑰需要 `get_login_creds`。這個網址必須直接回應 200 與 `application/json`，不能重新導向。

使用 Play 應用程式簽署時，填入 Play 管理中心顯示的 SHA-256。

## 正式簽章

正式 APK 由 `apk.yml` 簽章並發佈到 GitHub Releases，版本編號使用執行編號。金鑰與 GitHub 設定見[部署](deployment.md)。正式版以 R8 縮減程式，外掛的保留規則由各套件自行提供。

在本機執行 `npm run bundle` 前設定以下環境變數，未設定時產生的檔案沒有簽章：

| 變數 | 內容 |
|---|---|
| `ANDROID_KEYSTORE_PATH` | 金鑰檔的完整路徑 |
| `ANDROID_KEYSTORE_PASSWORD` | 金鑰檔密碼 |
| `ANDROID_KEY_ALIAS` | 預設為 `dreamer` |
| `ANDROID_KEY_PASSWORD` | 預設與金鑰檔密碼相同 |
| `VERSION_CODE` | 每次上架都要增加的整數 |
| `VERSION_NAME` | 顯示的版本，例如 `1.0.0` |

## iOS

尚未建立專案，需要在 Mac 上完成：

1. 安裝相容版本的 `@capacitor/ios` 與 `@capacitor/keyboard`，在 `apps/mobile` 執行 `npx cap add ios`。
2. 建立 iOS 用戶端 ID，填入 `VITE_GOOGLE_IOS_CLIENT_ID`，並加到 API `GOOGLE_CLIENT_IDS` 的後面。
3. 在 `Info.plist` 的 `CFBundleURLSchemes` 加入反向的 iOS 用戶端 ID，並把 `UIViewControllerBasedStatusBarAppearance` 設為 `YES`。
4. 為 `GoogleAccessPlugin` 撰寫 iOS 版本，否則無法授權 Drive。
5. 以 `apps/web/public/favicon.svg` 製作圖示，啟動畫面背景設為 `#080b12`。
6. 使用網站連結時，加入 Associated Domains 與 `apple-app-site-association`。

App Store 要求提供第三方登入的 App 同時提供符合隱私條件的登入方式，上架前需先確認。
