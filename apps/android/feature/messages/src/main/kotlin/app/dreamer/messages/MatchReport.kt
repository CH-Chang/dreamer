package app.dreamer.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.social.reportReasons
import app.dreamer.ui.Actions
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.ErrorText
import app.dreamer.ui.Field
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Text
import app.dreamer.ui.TickRow

private const val MAX_NOTE = 500

@Composable
internal fun MatchReport(hint: String, messageId: String?, viewModel: MatchChatViewModel, onClose: () -> Unit) =
    Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
        val action = remember { viewModel.action() }
        val progress by action.state.collectAsStateWithLifecycle()
        val note = rememberTextFieldState()
        var reason by remember { mutableStateOf<String?>(null) }
        if (progress.isDone) {
            Text("謝謝你的檢舉，管理員會查看。", Modifier.semantics { liveRegion = LiveRegionMode.Polite })
            Actions { Button("完成", onClose, look = Look.Ghost) }
            return@Column
        }
        Text(hint, color = LocalPalette.current.dim)
        Column {
            Dim("原因")
            for ((value, label) in reportReasons) {
                TickRow(reason == value, { reason = value }, isRound = true, isEnabled = !progress.isBusy) { Text(label) }
            }
        }
        Field(
            state = note,
            label = "補充說明，可以不填",
            max = MAX_NOTE,
            lines = TextFieldLineLimits.MultiLine(minHeightInLines = 2),
            isEnabled = !progress.isBusy,
        )
        ErrorText(progress.notice)
        Actions {
            Button("取消", onClose, look = Look.Quiet)
            Button(
                label = "送出檢舉",
                onClick = {
                    val chosen = reason ?: return@Button
                    action.run { viewModel.report(messageId, chosen, note.text.toString().trim()) }
                },
                isBusy = progress.isBusy,
                isEnabled = reason != null,
                hasFailed = progress.notice != null,
            )
        }
    }
