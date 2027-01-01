package app.dreamer.account

import androidx.activity.compose.LocalActivity
import androidx.compose.runtime.Composable
import app.dreamer.data.AppInterface
import app.dreamer.ui.Glyph
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.Row

@Composable
internal fun InterfaceRow(viewModel: SettingsViewModel) {
    val activity = LocalActivity.current
    val sharesSignIn = LocalCapabilities.current.isServer
    val hint = if (sharesSignIn) "目前使用原生版，登入狀態會保留。" else "目前使用原生版，網頁版需要另外登入 Google。"
    Row("切換到網頁版", glyph = Glyph.Open, hint = hint) {
        if (activity != null) viewModel.interfaces.switchTo(AppInterface.Web, activity)
    }
}
