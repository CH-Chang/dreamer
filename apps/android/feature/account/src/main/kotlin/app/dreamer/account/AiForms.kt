package app.dreamer.account

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.KeyboardActionHandler
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Field
import kotlinx.coroutines.flow.drop

@Composable
internal fun KeyForm(viewModel: AiGuideViewModel) = CheckForm(
    label = "Gemini API 金鑰",
    hint = "金鑰只存在這台裝置，只會傳給 Google。登出或更換連線、帳號時會刪除。",
    action = "測試金鑰",
    initial = null,
    viewModel = viewModel,
    onTyped = {},
    onCheck = viewModel::useKey,
)

@Composable
internal fun ProjectForm(project: String, viewModel: AiGuideViewModel) = CheckForm(
    label = "GCP 專案 ID",
    hint = "測試時 Google 會請你授權使用這個專案。",
    action = "測試專案",
    initial = project,
    viewModel = viewModel,
    onTyped = viewModel::rememberProject,
    onCheck = viewModel::useProject,
)

@Composable
private fun CheckForm(
    label: String,
    hint: String,
    action: String,
    initial: String?,
    viewModel: AiGuideViewModel,
    onTyped: suspend (String) -> Unit,
    onCheck: suspend (String) -> Unit,
) = Stack(12.dp, Modifier.padding(top = 4.dp)) {
    val text = rememberTextFieldState(initial.orEmpty())
    val doing = rememberDoing(viewModel)
    val page by viewModel.page.collectAsStateWithLifecycle()
    val check: () -> Unit = {
        val typed = text.text.trim().toString()
        if (typed.isNotEmpty()) doing.run { onCheck(typed) }
    }
    LaunchedEffect(text) {
        snapshotFlow { text.text.trim().toString() }.drop(1).collect {
            doing.clearError()
            onTyped(it)
        }
    }
    Stack(6.dp) {
        if (initial == null) SecretField(text, label, doing.isBusy, doing.error != null, check)
        else Field(
            state = text,
            label = label,
            keyboard = plainKeyboard,
            isEnabled = !doing.isBusy,
            isInvalid = doing.error != null,
            onSubmit = KeyboardActionHandler { check() },
        )
        Dim(hint)
    }
    ErrorText(doing.error)
    if (doing.error != null) page?.let { GoogleLink("前往處理", it) }
    DoingButton(action, doing, Modifier.fillMaxWidth(), isEnabled = text.text.isNotBlank(), onClick = check)
}
