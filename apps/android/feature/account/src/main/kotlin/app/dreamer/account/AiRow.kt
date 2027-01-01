package app.dreamer.account

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.AiFinding
import app.dreamer.data.AiMode
import app.dreamer.data.AiPath
import app.dreamer.data.OwnAiState
import app.dreamer.data.User
import app.dreamer.data.UserPatch
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.Choice
import app.dreamer.ui.ChoiceGroup
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.Look
import app.dreamer.ui.Text

private val modes = listOf(
    Choice(AiMode.System, "系統提供的額度", "使用夢貘每天與每月的免費次數。"),
    Choice(AiMode.Custom, "我的 Google 帳號", "費用由你的帳號支付，不占用系統額度。"),
)

@Composable
internal fun AiRow(user: User, viewModel: SettingsViewModel) {
    val own by viewModel.ownAi.collectAsStateWithLifecycle()
    val hasSystem = LocalCapabilities.current.systemAi
    val isOwn = !hasSystem || user.aiMode == AiMode.Custom
    val value = if (!isOwn) "系統額度" else if (own.isReady) "我的帳號" else "還沒設定"
    SheetRow("AI 帳號", Glyph.Spark, value) {
        val saving = rememberDoing(viewModel)
        if (hasSystem) ChoiceGroup("AI 執行模式", user.aiMode, modes, isEnabled = !saving.isBusy) { mode ->
            saving.run { viewModel.update(UserPatch(aiMode = mode)) }
        }
        ErrorText(saving.error)
        if (isOwn) AiAccess(own, viewModel)
    }
    if (!hasSystem && own.isReady) SheetRow("AI 模型", Glyph.Settings) {
        ModelSettings(hiltViewModel<AdminViewModel>(), own.hasKey)
    }
}

@Composable
private fun AiAccess(own: OwnAiState, viewModel: SettingsViewModel) = Stack(12.dp) {
    var findings by remember(own) { mutableStateOf<List<AiFinding>?>(null) }
    val testing = rememberDoing(viewModel)
    val removing = rememberDoing(viewModel)
    if (own.isReady) {
        Text(if (own.hasKey) "使用 Gemini API 金鑰，只存在這台裝置。" else "使用 GCP 專案「${own.project}」。")
        Actions {
            Button("更換", { viewModel.openGuide(AiPath.Choose) }, look = Look.Ghost)
            DoingButton("測試", testing, look = Look.Ghost) {
                findings = null
                testing.run { findings = viewModel.testAi(own) }
            }
            DoingButton("移除", removing, look = Look.Quiet) {
                findings = null
                testing.clearError()
                removing.run { viewModel.removeAi(own) }
            }
        }
    } else {
        Dim("還沒設定。費用由 Google 直接向你的帳號收取。")
        Button("開始設定", { viewModel.openGuide() }, Modifier.fillMaxWidth(), Look.Ghost)
    }
    ErrorText(testing.error ?: removing.error)
    findings?.let { Findings(it) }
    Button("怎麼取得金鑰", { viewModel.openGuide(AiPath.Key) }, look = Look.Quiet)
}
