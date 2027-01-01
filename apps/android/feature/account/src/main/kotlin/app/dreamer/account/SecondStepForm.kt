package app.dreamer.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.KeyboardActionHandler
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import app.dreamer.data.SecondStepMethod
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Field
import app.dreamer.ui.Glyph
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Rule
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import kotlinx.coroutines.flow.drop

private val methodNames = linkedMapOf(
    SecondStepMethod.Passkey to "通行密鑰",
    SecondStepMethod.Totp to "驗證器 App",
    SecondStepMethod.Recovery to "備用碼",
)

@Composable
internal fun SecondStepForm(
    owner: ViewModel,
    methods: List<SecondStepMethod>,
    canUsePasskeys: Boolean,
    onPasskey: suspend () -> Unit,
    onCode: suspend (SecondStepMethod, String) -> Unit,
) = Stack(20.dp) {
    val usable = methodNames.keys.filter { it in methods && (it != SecondStepMethod.Passkey || canUsePasskeys) }
    var chosen by remember { mutableStateOf<SecondStepMethod?>(null) }
    val method = chosen ?: usable.firstOrNull()
    val code = rememberTextFieldState()
    val focus = remember { FocusRequester() }
    val doing = rememberDoing(owner)
    val send: (String) -> Unit = { typed ->
        if (method == SecondStepMethod.Passkey) doing.run(onPasskey)
        else if (method != null && typed.isNotBlank()) doing.run { onCode(method, typed) }
    }
    LaunchedEffect(code) { snapshotFlow { code.text.toString() }.drop(1).collect { if (it.isNotEmpty()) doing.clearError() } }
    OnError(doing) {
        if (method == SecondStepMethod.Totp) code.clearText()
        if (method != SecondStepMethod.Passkey) focus.requestFocus()
    }

    when (method) {
        null -> Text("這台裝置不能使用通行密鑰，請換到存有通行密鑰的裝置。")
        SecondStepMethod.Passkey -> Soft("用指紋、臉或螢幕鎖確認是你。")
        SecondStepMethod.Totp -> CodeField(code, doing.isBusy, doing.error != null, focus, send)
        SecondStepMethod.Recovery -> RecoveryField(code, doing, focus, send)
    }
    ErrorText(doing.error)
    if (method != null) {
        val isPasskey = method == SecondStepMethod.Passkey
        DoingButton(
            label = if (isPasskey) "使用通行密鑰" else "繼續",
            doing = doing,
            modifier = Modifier.fillMaxWidth(),
            glyph = Glyph.Key.takeIf { isPasskey },
        ) { send(code.text.toString()) }
    }
    if (usable.size > 1) FlowRow(Modifier.fillMaxWidth(), Arrangement.spacedBy(12.dp, Alignment.CenterHorizontally)) {
        for (other in usable.filter { it != method }) Button(
            label = "改用${methodNames[other]}",
            onClick = {
                chosen = other
                code.clearText()
                doing.clearError()
            },
            look = Look.Quiet,
            isEnabled = !doing.isBusy,
            isSmall = true,
        )
    }
    if (method == null || method == SecondStepMethod.Recovery) Column {
        Rule(Modifier.padding(bottom = 16.dp))
        Marked(
            "驗證器和通行密鑰都不在了，就只能用備用碼。備用碼也沒有時，夢貘無法替你關閉兩步驟驗證。有問題請來信 $CONTACT。",
            style = Type.small,
            color = LocalPalette.current.dim,
        )
    }
}

@Composable
private fun RecoveryField(code: TextFieldState, doing: Doing, focus: FocusRequester, onSend: (String) -> Unit) = Column {
    Field(
        state = code,
        modifier = Modifier.focusRequester(focus),
        label = "備用碼",
        keyboard = plainKeyboard,
        isEnabled = !doing.isBusy,
        isInvalid = doing.error != null,
        onSubmit = KeyboardActionHandler { onSend(code.text.toString()) },
    )
    Dim("每一組只能用一次。", Modifier.padding(top = 6.dp))
    LaunchedEffect(focus) { focus.requestFocus() }
}
