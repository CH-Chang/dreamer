package app.dreamer.messages

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.dreamer.data.MatchChat
import app.dreamer.data.Message
import app.dreamer.ui.SheetFor

internal enum class MatchStep(val title: String) {
    Stars("星圖"),
    Chat("聊天選項"),
    Message("訊息選項"),
    Close("結束聊天"),
    Block("封鎖"),
    ReportChat("檢舉"),
    ReportMessage("檢舉訊息"),
}

@Stable
internal class MatchSteps {
    var step by mutableStateOf<MatchStep?>(null)
    var message by mutableStateOf<Message?>(null)
        private set

    fun choose(chosen: Message) {
        message = chosen
        step = MatchStep.Message
    }

    fun close() {
        step = null
    }
}

@Composable
internal fun MatchDialog(
    chat: MatchChat,
    steps: MatchSteps,
    viewModel: MatchChatViewModel,
    onLeave: () -> Unit,
    onNotice: (String) -> Unit,
) = SheetFor(steps.step, steps::close, MatchStep::title) { step ->
    val message = steps.message
    when (step) {
        MatchStep.Stars -> StarChart(chat)
        MatchStep.Chat -> {
            if (chat.isOpen) Choice("結束聊天") { steps.step = MatchStep.Close }
            Choice("封鎖") { steps.step = MatchStep.Block }
            Choice("檢舉") { steps.step = MatchStep.ReportChat }
        }
        MatchStep.Message -> if (message != null) {
            CopyChoice(message.text, onNotice, steps::close)
            if (!message.isMine) Choice("檢舉") { steps.step = MatchStep.ReportMessage }
        }
        MatchStep.Close -> Confirm(
            text = "結束後，你們都不能再傳訊息，也不會知道彼此是誰。",
            label = "結束",
            action = viewModel.model.changing,
            onConfirm = { viewModel.end(chat, steps::close) },
            onCancel = steps::close,
        )
        MatchStep.Block -> Confirm(
            text = "聊天會結束，夢友不會再讓你們遇見。你不會知道對方是誰，所以還是可能看到彼此公開的夢和留言。對方不會收到通知。",
            label = "封鎖",
            action = viewModel.model.leaving,
            onConfirm = { viewModel.block(onLeave) },
            onCancel = steps::close,
        )
        MatchStep.ReportChat -> MatchReport(
            hint = "管理員會知道你們是誰，但看不到聊天內容。要附上內容，請從那則訊息檢舉。",
            messageId = null,
            viewModel = viewModel,
            onClose = steps::close,
        )
        MatchStep.ReportMessage -> if (message != null) {
            MatchReport("管理員會看到這則訊息，看不到其他對話。", message.id, viewModel, steps::close)
        }
    }
}
