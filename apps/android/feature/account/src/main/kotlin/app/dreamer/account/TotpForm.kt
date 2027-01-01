package app.dreamer.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.dreamer.data.TotpSetup
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Look
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.openPage
import kotlinx.coroutines.flow.drop

@Composable
internal fun TotpForm(setup: TotpSetup, viewModel: SecurityViewModel, onClose: () -> Unit) = Stack(20.dp) {
    val context = LocalContext.current
    val code = rememberTextFieldState()
    val focus = remember { FocusRequester() }
    val doing = rememberDoing(viewModel)
    val send: (String) -> Unit = { typed -> doing.run { if (viewModel.finishTotp(setup, typed)) onClose() } }
    LaunchedEffect(code) { snapshotFlow { code.text.toString() }.drop(1).collect { if (it.isNotEmpty()) doing.clearError() } }
    OnError(doing) {
        code.clearText()
        focus.requestFocus()
    }
    Soft("用 Google Authenticator 這類驗證器 App 掃描，或輸入下面的金鑰，再填入它顯示的六位數字。開啟後，其他裝置會登出，要重新登入。")
    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(16.dp), Alignment.CenterHorizontally) {
        Button("用驗證器 App 開啟", { context.openPage(setup.uri) }, Modifier.fillMaxWidth(), Look.Ghost)
        QrCode(setup.uri, "驗證器的 QR Code")
        SelectionContainer {
            val secret = remember(setup) { setup.secret.chunked(4).joinToString(" ") }
            Text(secret, style = Type.body.copy(letterSpacing = 0.8.sp), align = TextAlign.Center)
        }
        CopyButton(setup.secret, "複製金鑰")
    }
    CodeField(code, doing.isBusy, doing.error != null, focus, send)
    ErrorText(doing.error)
    Actions {
        Button("取消", onClose, look = Look.Quiet)
        DoingButton("開啟兩步驟驗證", doing, isEnabled = code.text.length == CODE_LENGTH) { send(code.text.toString()) }
    }
}
