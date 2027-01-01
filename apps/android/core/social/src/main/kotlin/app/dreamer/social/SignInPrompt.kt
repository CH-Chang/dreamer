package app.dreamer.social

import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Sheet
import app.dreamer.ui.Text

@Composable
fun SignInPrompt(isOpen: Boolean, reason: String, onClose: () -> Unit) = Sheet(isOpen, onClose, reason) {
    val navigator = LocalNavigator.current
    Text("登入後會回到這一頁。", color = LocalPalette.current.dim)
    Actions(Modifier.padding(top = 24.dp)) {
        Button("取消", onClose, look = Look.Quiet)
        Button("登入", {
            onClose()
            navigator.signIn()
        })
    }
}
