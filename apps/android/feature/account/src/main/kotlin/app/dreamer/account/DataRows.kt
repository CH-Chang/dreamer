package app.dreamer.account

import androidx.compose.foundation.text.input.KeyboardActionHandler
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import app.dreamer.data.User
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Field
import app.dreamer.ui.Glyph
import app.dreamer.ui.Look
import app.dreamer.ui.Row
import app.dreamer.ui.Sheet
import app.dreamer.ui.Text
import java.time.LocalDate

@Composable
internal fun ConnectionRow(viewModel: SettingsViewModel) {
    val doing = rememberDoing(viewModel)
    var isConnected by remember { mutableStateOf(false) }
    Row("檢查連線", glyph = Glyph.Globe, isBusy = doing.isBusy) {
        isConnected = false
        doing.run {
            viewModel.checkServer()
            isConnected = true
        }
    }
    RowNote(if (isConnected) "伺服器連線正常" else doing.error, isWarning = !isConnected)
}

@Composable
internal fun DownloadRow(viewModel: SettingsViewModel) {
    val context = LocalContext.current
    val doing = rememberDoing(viewModel)
    Row("下載我的資料", glyph = Glyph.Download, hint = "一個 JSON 檔，不含雲端硬碟裡的圖片和影片", isBusy = doing.isBusy) {
        doing.run { context.shareFile("夢貘-${LocalDate.now()}.json", "application/json", viewModel.export()) }
    }
    RowNote(doing.error, isWarning = true)
}

@Composable
internal fun DevicesRow(viewModel: SettingsViewModel) = SheetRow("登入的裝置", Glyph.Devices) {
    val doing = rememberDoing(viewModel)
    Text("手機遺失或用過別人的電腦時，可以讓所有裝置都登出，包括這一台。")
    ErrorText(doing.error)
    DoingButton("登出所有裝置", doing) { doing.run(viewModel::signOutEverywhere) }
}

@Composable
internal fun DriveDeletionRow() = SheetRow("刪除資料", Glyph.Trash) {
    Text("要全部刪除，請到你的 Google 雲端硬碟，刪除試算表「夢貘日記」和存放作品的資料夾。")
}

@Composable
internal fun DeletionRow(user: User, viewModel: SettingsViewModel) {
    var isOpen by rememberSaveable { mutableStateOf(false) }
    Row("刪除帳號", glyph = Glyph.Trash, isWarning = true) { isOpen = true }
    Sheet(isOpen, { isOpen = false }, "刪除帳號", isAlert = true) { DeletionForm(user, viewModel) { isOpen = false } }
}

@Composable
private fun DeletionForm(user: User, viewModel: SettingsViewModel, onCancel: () -> Unit) = Stack {
    val typed = rememberTextFieldState()
    val doing = rememberDoing(viewModel)
    val isConfirmed = normalizeHandle(typed.text.toString()) == user.handle
    val delete = { if (isConfirmed) doing.run(viewModel::deleteAccount) }
    Text("你的帳號、夢境、留言、類別和編輯紀錄會永久刪除，無法復原。")
    Dim("你 Google 雲端硬碟裡的檔案仍是你的，會留著。你用過的 AI 次數和個人上限也會留下，避免額度被重設。")
    Field(
        state = typed,
        label = "輸入你的 ID「${user.handle}」確認",
        keyboard = plainKeyboard,
        onSubmit = KeyboardActionHandler { delete() },
    )
    ErrorText(doing.error)
    Actions {
        Button("取消", onCancel, look = Look.Quiet, isEnabled = !doing.isBusy)
        DoingButton("永久刪除", doing, look = Look.Danger, isEnabled = isConfirmed, onClick = delete)
    }
}
