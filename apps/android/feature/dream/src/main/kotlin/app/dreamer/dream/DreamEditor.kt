package app.dreamer.dream

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Dream
import app.dreamer.data.DreamPatch
import app.dreamer.data.Loaded
import app.dreamer.engraving.Picture
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.DreamOptions
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Field
import app.dreamer.ui.LocalDock
import app.dreamer.ui.LocalGuard
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.MicButton
import app.dreamer.ui.Page
import app.dreamer.ui.Side
import app.dreamer.ui.TextPhase
import app.dreamer.ui.UnsavedGuard
import app.dreamer.ui.WritingField
import app.dreamer.ui.dateLabel
import app.dreamer.ui.rememberDictation
import java.time.LocalDate

private fun <T> T.ifNot(former: T) = takeIf { it != former }

@Composable
internal fun DreamEditor(dream: Dream, viewModel: DreamViewModel, onClose: () -> Unit) {
    val original = remember { dream }
    val title = rememberTextFieldState(original.title)
    val text = rememberTextFieldState(original.description)
    var visibility by rememberSaveable { mutableStateOf(original.visibility) }
    var kind by rememberSaveable { mutableStateOf(original.kind) }
    var tags by rememberSaveable { mutableStateOf(original.tags) }
    val save = remember { viewModel.action() }
    val polish = remember { viewModel.action() }
    val saving by save.state.collectAsStateWithLifecycle()
    val polishing by polish.state.collectAsStateWithLifecycle()
    val hasTags by viewModel.hasTags.collectAsStateWithLifecycle(true)
    val loaded by viewModel.page.collectAsStateWithLifecycle()
    val categories = (loaded as? Loaded.Ready)?.value?.categories.orEmpty()
    val description = text.text.toString()
    val dictation = rememberDictation { spoken -> text.edit { append(spoken) } }
    val patch = {
        DreamPatch(
            title = title.text.toString().ifNot(original.title),
            description = text.text.toString().ifNot(original.description),
            kind = kind.ifNot(original.kind),
            tags = tags.ifNot(original.tags),
            visibility = visibility.ifNot(original.visibility),
        )
    }
    val guard = LocalGuard.current
    val leave = { guard.leave(onClose) }
    BackHandler { if (!saving.isBusy) leave() }
    UnsavedGuard(patch() != DreamPatch())

    Box {
        Page(Picture.Dream(original.engraving, original.id), spacing = 24.dp) {
            Dim(dateLabel(LocalDate.parse(original.date)))
            Field(title, label = "標題", isEnabled = !saving.isBusy)
            WritingField(text, lines = 9, isReadOnly = saving.isBusy)
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.weight(1f)) { TextPhase(description) }
                Button(
                    label = "潤飾",
                    onClick = {
                        dictation.finish()
                        polish.run { viewModel.polish(text) }
                    },
                    look = Look.Quiet,
                    isBusy = polishing.isBusy,
                    isEnabled = description.isNotBlank(),
                    hasFailed = polishing.notice != null,
                )
                MicButton(dictation, isEnabled = !saving.isBusy && !polishing.isBusy)
            }
            DreamOptions(
                visibility = visibility,
                kind = kind,
                tags = tags,
                categories = categories,
                isEnabled = !saving.isBusy,
                hasTags = hasTags,
                onVisibility = { visibility = it },
                onKind = { kind = it },
                onTags = { tags = it },
            )
            Spacer(Modifier.height(72.dp))
        }
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .windowInsetsPadding(WindowInsets.ime.union(WindowInsets(bottom = LocalDock.current)))
                .fillMaxWidth()
                .background(LocalPalette.current.ground)
                .padding(horizontal = Side, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            ErrorText(saving.notice ?: polishing.notice)
            Actions {
                Button("取消", leave, look = Look.Quiet, isEnabled = !saving.isBusy)
                Button(
                    label = "儲存",
                    onClick = {
                        dictation.finish()
                        save.run {
                            viewModel.save(patch())
                            onClose()
                        }
                    },
                    isBusy = saving.isBusy,
                    isEnabled = description.isNotBlank() && !polishing.isBusy,
                    hasFailed = saving.notice != null,
                )
            }
        }
    }
}
