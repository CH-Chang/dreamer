package app.dreamer.social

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
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Report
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

val reportReasons = linkedMapOf(
    "spam" to "垃圾訊息或廣告",
    "harassment" to "騷擾或霸凌",
    "sexual" to "色情內容",
    "illegal" to "違法內容",
    "other" to "其他",
)

@Composable
internal fun BlockForm(handle: String, onClose: () -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
    val viewModel = hiltViewModel<SocialViewModel>()
    val action = remember(handle) { viewModel.action() }
    val progress by action.state.collectAsStateWithLifecycle()
    Text("你們會看不到彼此的夢和留言，也不能互相關注或傳訊息。現有的關注會解除，對方不會收到通知。", color = LocalPalette.current.dim)
    ErrorText(progress.notice)
    Actions {
        Button("取消", onClose, look = Look.Quiet)
        Button(
            label = "封鎖",
            onClick = {
                action.run {
                    viewModel.block(handle)
                    onClose()
                }
            },
            look = Look.Danger,
            isBusy = progress.isBusy,
            hasFailed = progress.notice != null,
        )
    }
}

@Composable
internal fun ReportForm(target: ReportTarget, onClose: () -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(20.dp)) {
    val viewModel = hiltViewModel<SocialViewModel>()
    val action = remember(target) { viewModel.action() }
    val progress by action.state.collectAsStateWithLifecycle()
    val note = rememberTextFieldState()
    var reason by remember(target) { mutableStateOf<String?>(null) }
    if (progress.isDone) {
        Text("謝謝你的檢舉，管理員會查看。", Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        Actions { Button("完成", onClose, look = Look.Ghost) }
        return@Column
    }
    if (target.type == MESSAGE) Text("管理員會看到這則訊息，看不到其他對話。", color = LocalPalette.current.dim)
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
                action.run { viewModel.report(Report(target.type, target.target, chosen, note.text.toString().trim())) }
            },
            isBusy = progress.isBusy,
            isEnabled = reason != null,
            hasFailed = progress.notice != null,
        )
    }
}
