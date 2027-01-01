package app.dreamer.account

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Loaded
import app.dreamer.ui.Glyph
import app.dreamer.ui.Row
import app.dreamer.ui.SwitchRow

@Composable
internal fun IdentityRows(viewModel: SettingsViewModel) {
    val identities by viewModel.identities.collectAsStateWithLifecycle()
    when (val loaded = identities) {
        Loaded.Waiting -> Row("登入方式", glyph = Glyph.Login)
        is Loaded.Failed ->
            Row("登入方式", glyph = Glyph.Login, hint = loaded.notice, value = "重試", onClick = viewModel::reloadIdentities)
        is Loaded.Ready -> for (identity in loaded.value) Row(
            label = "登入方式",
            glyph = Glyph.Login,
            hint = identity.email.ifEmpty { null },
            value = if (identity.provider == "google") "Google" else identity.provider,
        )
    }
}

@Composable
internal fun ScreenshotRow(viewModel: SecurityViewModel) {
    val isBlocked by viewModel.blocksScreenshots.collectAsStateWithLifecycle()
    val saving = rememberDoing(viewModel)
    SwitchRow(
        label = "防止螢幕截圖",
        isOn = isBlocked,
        glyph = Glyph.Capture,
        hint = "這支手機上的夢貘不能被截圖、錄影或分享畫面，最近使用的 App 裡也看不到內容。別的裝置不受影響。",
        isEnabled = !saving.isBusy,
    ) { blocks -> saving.run { viewModel.blockScreenshots(blocks) } }
    RowNote(saving.error, isWarning = true)
}
