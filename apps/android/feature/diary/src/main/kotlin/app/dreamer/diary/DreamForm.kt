package app.dreamer.diary

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Draft
import app.dreamer.ui.Button
import app.dreamer.ui.MicButton
import app.dreamer.ui.TextPhase
import app.dreamer.ui.WritingField
import app.dreamer.ui.isSubmit
import app.dreamer.ui.onKeys
import app.dreamer.ui.rememberDictation
import java.time.LocalDate
import kotlinx.coroutines.flow.drop

@Composable
internal fun rememberDescription(date: LocalDate, draft: Draft, viewModel: CalendarViewModel): TextFieldState {
    val text = remember { TextFieldState(draft.description) }
    LaunchedEffect(text) {
        snapshotFlow { text.text.toString() }.drop(1).collect { written ->
            viewModel.changeDraft(date) { it.copy(description = written) }
        }
    }
    return text
}

@Composable
internal fun DreamForm(
    date: LocalDate,
    draft: Draft,
    isFocused: Boolean,
    viewModel: CalendarViewModel,
    onContinue: () -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
    val text = rememberDescription(date, draft, viewModel)
    val sending by viewModel.sending.collectAsStateWithLifecycle()
    val isBusy = sending[date]?.isBusy == true
    val focus = remember { FocusRequester() }
    val wantsFocus by rememberUpdatedState(isFocused)
    LaunchedEffect(Unit) { if (wantsFocus) focus.requestFocus() }
    val dictation = rememberDictation { heard ->
        text.edit { append(heard) }
        viewModel.changeDraft(date) { it.copy(description = text.text.toString()) }
    }
    val proceed = {
        dictation.finish()
        onContinue()
    }
    val keys = Modifier.onKeys { event ->
        val isSubmit = event.isSubmit && text.composition == null
        if (isSubmit && text.text.isNotBlank() && !isBusy) proceed()
        isSubmit
    }
    WritingField(text, 5, keys.focusRequester(focus), "我記得有一片很黑的水", isReadOnly = isBusy)
    Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
        TextPhase(text.text.toString())
        MicButton(dictation, isEnabled = !isBusy)
    }
    Button("封進信裡", proceed, Modifier.fillMaxWidth(), isBusy = isBusy, isEnabled = text.text.isNotBlank())
}
