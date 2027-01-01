package app.dreamer.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import app.dreamer.data.Action
import app.dreamer.data.Progress
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Glyph
import app.dreamer.ui.Heading
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Row
import app.dreamer.ui.Sheet
import app.dreamer.ui.Text
import app.dreamer.ui.Type

@Stable
internal class Doing(private val action: Action, state: State<Progress>) {
    private val progress by state
    private var isHushed by mutableStateOf(false)

    val isBusy get() = progress.isBusy
    val error get() = progress.notice.takeUnless { isHushed }

    fun run(work: suspend () -> Unit) {
        isHushed = false
        action.run(work)
    }

    fun clearError() {
        isHushed = true
    }
}

@Composable
internal fun rememberDoing(owner: ViewModel): Doing {
    val action = remember(owner) { Action(owner.viewModelScope) }
    val state = action.state.collectAsStateWithLifecycle()
    return remember(action, state) { Doing(action, state) }
}

@Composable
internal fun DoingButton(
    label: String,
    doing: Doing,
    modifier: Modifier = Modifier,
    look: Look = Look.Primary,
    glyph: Glyph? = null,
    isEnabled: Boolean = true,
    isSmall: Boolean = false,
    onClick: () -> Unit,
) = Button(label, onClick, modifier, look, glyph, doing.isBusy, isEnabled, doing.error != null, isSmall)

@Composable
internal fun Stack(spacing: Dp = 24.dp, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) =
    Column(modifier.fillMaxWidth(), Arrangement.spacedBy(spacing), content = content)

@Composable
internal fun Section(title: String, spacing: Dp = 8.dp, content: @Composable ColumnScope.() -> Unit) = Stack(spacing) {
    Heading(title)
    content()
}

@Composable
internal fun Soft(text: String, modifier: Modifier = Modifier) = Text(text, modifier, color = LocalPalette.current.dim)

@Composable
internal fun SheetRow(
    label: String,
    glyph: Glyph,
    value: String? = null,
    hint: String? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    var isOpen by rememberSaveable { mutableStateOf(false) }
    Row(label, glyph = glyph, value = value, hint = hint) { isOpen = true }
    Sheet(isOpen, { isOpen = false }, label) { Stack(content = content) }
}

@Composable
internal fun RowNote(text: String?, isWarning: Boolean = false) {
    if (text == null) return
    val palette = LocalPalette.current
    val color = if (isWarning) palette.warn else palette.dim
    Text(text, Modifier.padding(vertical = 8.dp).semantics { liveRegion = LiveRegionMode.Polite }, Type.small, color)
}

@Composable
internal fun Confirm(owner: ViewModel, text: String, action: String, onClose: () -> Unit, onConfirm: suspend () -> Unit) = Stack {
    val doing = rememberDoing(owner)
    Soft(text)
    ErrorText(doing.error)
    Actions {
        Button("取消", onClose, look = Look.Quiet)
        DoingButton(action, doing, look = Look.Danger) {
            doing.run {
                onConfirm()
                onClose()
            }
        }
    }
}

@Composable
internal fun OnError(doing: Doing, work: suspend () -> Unit) = LaunchedEffect(doing.error) {
    if (doing.error != null) work()
}
