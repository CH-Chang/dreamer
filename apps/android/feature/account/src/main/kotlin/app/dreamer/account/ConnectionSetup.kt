package app.dreamer.account

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.KeyboardActionHandler
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import app.dreamer.data.ConnectionMode
import app.dreamer.engraving.Picture
import app.dreamer.ui.Choice
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Field
import app.dreamer.ui.Page
import app.dreamer.ui.PageHead
import app.dreamer.ui.Row
import app.dreamer.ui.Rows
import app.dreamer.ui.Tick
import kotlinx.coroutines.flow.drop

private val modes = listOf(
    Choice(ConnectionMode.Server, "連線到伺服器", "在多個裝置同步，也能看別人的夢、留言和分享。"),
    Choice(ConnectionMode.Drive, "Google Drive", "不需要伺服器。夢存在你自己的試算表，只有你看得到。"),
)
private val addressKeyboard = KeyboardOptions(
    capitalization = KeyboardCapitalization.None,
    autoCorrectEnabled = false,
    keyboardType = KeyboardType.Uri,
)

@Composable
fun ConnectionSetup() = Page(Picture.Sky()) {
    val viewModel = hiltViewModel<ConnectionViewModel>()
    val address = rememberTextFieldState(viewModel.address)
    val doing = rememberDoing(viewModel)
    var mode by rememberSaveable { mutableStateOf(ConnectionMode.Server) }
    val isServer = mode == ConnectionMode.Server
    val next = {
        doing.run { if (isServer) viewModel.connectServer(address.text.toString()) else viewModel.connectDrive() }
    }
    LaunchedEffect(address) {
        snapshotFlow { address.text.toString() }.drop(1).collect { doing.clearError() }
    }
    PageHead("夢要收在哪裡", note = "之後可以在設定裡更換。")
    Rows {
        for ((value, label, hint) in modes) Row(
            label = label,
            hint = hint,
            isEnabled = !doing.isBusy,
            end = { Tick(value == mode, isRound = true) },
        ) { mode = value }
    }
    AnimatedVisibility(isServer) {
        Stack(8.dp) {
            Field(
                state = address,
                label = "伺服器網址",
                placeholder = "dreamer.example.com",
                keyboard = addressKeyboard,
                isEnabled = !doing.isBusy,
                isInvalid = doing.error != null,
                onSubmit = KeyboardActionHandler { next() },
            )
            ErrorText(doing.error)
        }
    }
    DoingButton(
        label = if (isServer) "測試並繼續" else "繼續",
        doing = doing,
        modifier = Modifier.fillMaxWidth(),
        isEnabled = !isServer || address.text.isNotBlank(),
        onClick = next,
    )
}
