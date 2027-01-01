package app.dreamer.messages

import android.content.ClipData
import android.content.ClipboardManager
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Action
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.ErrorText
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.MenuItem
import app.dreamer.ui.Text

@Composable
internal fun Choice(label: String, onClick: () -> Unit) = MenuItem(label, onClick)

@Composable
internal fun CopyChoice(text: String, onNotice: (String) -> Unit, onDone: () -> Unit) {
    val clipboard = LocalContext.current.getSystemService(ClipboardManager::class.java)
    Choice("複製文字") {
        onDone()
        val isCopied = runCatching { clipboard.setPrimaryClip(ClipData.newPlainText("訊息", text)) }.isSuccess
        onNotice(if (isCopied) "已複製" else "無法複製，請長按文字選取")
    }
}

@Composable
internal fun Confirm(text: String, label: String, action: Action, onConfirm: () -> Unit, onCancel: () -> Unit) {
    val progress by action.state.collectAsStateWithLifecycle()
    DisposableEffect(action) { onDispose(action::forget) }
    Text(text, color = LocalPalette.current.dim)
    ErrorText(progress.notice)
    Actions(Modifier.padding(top = 24.dp)) {
        Button("取消", onCancel, look = Look.Quiet)
        Button(label, onConfirm, look = Look.Danger, isBusy = progress.isBusy, hasFailed = progress.notice != null)
    }
}
