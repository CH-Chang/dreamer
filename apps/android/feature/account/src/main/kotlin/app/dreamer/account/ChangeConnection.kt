package app.dreamer.account

import androidx.compose.foundation.layout.offset
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.Look
import app.dreamer.ui.MessageBox
import app.dreamer.ui.Text

@Composable
internal fun ChangeConnection() = Stack(0.dp) {
    val viewModel = hiltViewModel<ConnectionViewModel>()
    val doing = rememberDoing(viewModel)
    if (LocalCapabilities.current.isServer) Dim(viewModel.address)
    DoingButton("更換連線方式", doing, Modifier.offset(x = (-10).dp), Look.Quiet) { doing.run(viewModel::changeConnection) }
    ErrorText(doing.error)
}

@Composable
internal fun ConnectionModeRow() {
    val viewModel = hiltViewModel<ConnectionViewModel>()
    val hint = if (LocalCapabilities.current.isServer) viewModel.address else "Google Drive"
    SheetRow("連線方式", Glyph.Link, hint = hint) {
        val doing = rememberDoing(viewModel)
        var isConfirming by remember { mutableStateOf(false) }
        val change = { doing.run(viewModel::changeConnection) }
        Text("更換時會先登出。原本的夢和草稿會留在原處，不會搬到新的地方。")
        ErrorText(doing.error)
        DoingButton("登出並更換連線方式", doing) { if (viewModel.hasWorkAtRisk) isConfirming = true else change() }
        MessageBox(
            isOpen = isConfirming,
            title = "作品還沒完成",
            message = "現在更換會失去正在製作的作品。",
            confirm = "仍要更換",
            isBusy = doing.isBusy,
            onConfirm = change,
            onCancel = { isConfirming = false },
        )
    }
}
