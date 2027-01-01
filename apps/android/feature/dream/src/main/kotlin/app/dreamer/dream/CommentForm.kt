package app.dreamer.dream

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.key
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Author
import app.dreamer.ui.Actions
import app.dreamer.ui.Avatar
import app.dreamer.ui.Button
import app.dreamer.ui.Corner
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Field
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Text
import app.dreamer.ui.ink
import app.dreamer.ui.isSubmit
import app.dreamer.ui.onKeys

@Composable
internal fun CommentForm(
    label: String,
    place: String,
    participants: List<Author>,
    viewModel: CommentsViewModel,
    isFocused: Boolean = false,
    onCancel: (() -> Unit)? = null,
    onSubmit: suspend (String) -> Unit,
) = Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
    val text = rememberTextFieldState(viewModel.unsent(place))
    val action = remember(place) { viewModel.action() }
    val progress by action.state.collectAsStateWithLifecycle()
    val focus = remember { FocusRequester() }
    val query by remember(text) {
        derivedStateOf { if (text.selection.collapsed) findMention(text.text.toString(), text.selection.end) else null }
    }
    var closed by remember { mutableStateOf<MentionQuery?>(null) }
    var active by remember(query) { mutableIntStateOf(0) }
    val matches = if (query == closed) emptyList() else participants.matching(query)
    val submit = {
        if (text.text.isNotBlank()) action.run {
            onSubmit(text.text.toString().trim())
            viewModel.keep(place, "")
            text.clearText()
        }
    }
    val mention = { author: Author ->
        query?.let { open ->
            val (completed, caret) = completeMention(text.text.toString(), open, author.handle)
            text.edit {
                replace(0, length, completed)
                selection = TextRange(caret)
            }
        }
        Unit
    }
    fun press(event: KeyEvent): Boolean {
        when {
            text.composition != null -> return false
            event.isSubmit -> submit()
            matches.isEmpty() -> return false
            event.key == Key.DirectionDown -> active = (active + 1).coerceAtMost(matches.lastIndex)
            event.key == Key.DirectionUp -> active = (active - 1).coerceAtLeast(0)
            event.key == Key.Enter || event.key == Key.Tab -> mention(matches[active.coerceAtMost(matches.lastIndex)])
            else -> return false
        }
        return true
    }
    BackHandler(matches.isNotEmpty()) { closed = query }
    LaunchedEffect(text, place) { snapshotFlow { text.text.toString() }.collect { viewModel.keep(place, it) } }
    LaunchedEffect(isFocused) { if (isFocused) focus.requestFocus() }

    Field(
        state = text,
        modifier = Modifier.focusRequester(focus).onKeys(::press),
        name = label,
        placeholder = "輸入 @ 可以提及對方",
        lines = TextFieldLineLimits.MultiLine(minHeightInLines = 2, maxHeightInLines = 8),
        isReadOnly = progress.isBusy,
    )
    Mentions(matches, active, mention)
    ErrorText(progress.notice)
    Actions {
        if (onCancel != null) Button("取消", onCancel, look = Look.Quiet, isSmall = true)
        Button(
            label = "送出",
            onClick = submit,
            look = Look.Quiet,
            isBusy = progress.isBusy,
            isEnabled = text.text.isNotBlank(),
            hasFailed = progress.notice != null,
            isSmall = true,
        )
    }
}

@Composable
private fun Mentions(matches: List<Author>, active: Int, onChoose: (Author) -> Unit) = AnimatedVisibility(matches.isNotEmpty()) {
    val palette = LocalPalette.current
    Column(
        Modifier
            .fillMaxWidth()
            .heightIn(max = 208.dp)
            .background(palette.raised, Corner)
            .border(1.dp, palette.line, Corner)
            .verticalScroll(rememberScrollState()),
    ) {
        matches.forEachIndexed { index, author -> Row(
            modifier = Modifier
                .fillMaxWidth()
                .ink { onChoose(author) }
                .background(if (index == active) palette.glow else Color.Transparent)
                .heightIn(min = 44.dp).padding(horizontal = 12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Avatar(author.avatarUrl, author.handle, 24.dp)
            Text(author.name)
            Dim("@${author.handle}")
        } }
    }
}
