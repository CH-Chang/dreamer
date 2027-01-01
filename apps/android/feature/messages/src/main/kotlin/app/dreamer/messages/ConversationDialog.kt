package app.dreamer.messages

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import app.dreamer.data.Partner
import app.dreamer.data.Message
import app.dreamer.data.Person
import app.dreamer.social.BlockSheet
import app.dreamer.social.ReportSheet
import app.dreamer.social.ReportTarget
import app.dreamer.ui.SheetFor

internal enum class Step(val title: String) {
    Person("對話選項"),
    Message("訊息選項"),
    Clear("刪除對話"),
    Unsend("收回訊息"),
}

@Stable
internal class ConversationSteps {
    var step by mutableStateOf<Step?>(null)
    var message by mutableStateOf<Message?>(null)
        private set
    var blocked by mutableStateOf<Person?>(null)
    var reported by mutableStateOf<ReportTarget?>(null)

    fun choose(chosen: Message) {
        message = chosen
        step = Step.Message
    }

    fun close() {
        step = null
    }

    fun block(person: Person) {
        close()
        blocked = person
    }

    fun report(type: String, target: String) {
        close()
        reported = ReportTarget(type, target)
    }
}

@Composable
internal fun ConversationDialog(
    person: Partner,
    steps: ConversationSteps,
    viewModel: ConversationViewModel,
    onLeave: () -> Unit,
    onNotice: (String) -> Unit,
) {
    SheetFor(steps.step, steps::close, Step::title) { step ->
        when (step) {
            Step.Person -> PersonChoices(person, steps)
            Step.Message -> steps.message?.let { MessageChoices(it, steps, onNotice) }
            Step.Clear -> Confirm(
                text = "這個對話只會從你這裡消失，對方還看得到。",
                label = "刪除",
                action = viewModel.model.leaving,
                onConfirm = { viewModel.clear(onLeave) },
                onCancel = steps::close,
            )
            Step.Unsend -> steps.message?.let { message ->
                val hint = if (message.attachment == null) "" else "，雲端硬碟裡的檔案也會刪除"
                Confirm(
                    text = "你們都不會再看到這則訊息$hint。",
                    label = "收回",
                    action = viewModel.model.changing,
                    onConfirm = { viewModel.unsend(message, onNotice, steps::close) },
                    onCancel = steps::close,
                )
            }
        }
    }
    BlockSheet(steps.blocked) {
        steps.blocked = null
        viewModel.afterBlock()
    }
    ReportSheet(steps.reported) { steps.reported = null }
}

@Composable
private fun PersonChoices(person: Partner, steps: ConversationSteps) {
    Choice("刪除對話") { steps.step = Step.Clear }
    if (!person.hasPage) return
    Choice("封鎖") { steps.block(person.person) }
    Choice("檢舉") { steps.report("user", person.handle) }
}

@Composable
private fun MessageChoices(message: Message, steps: ConversationSteps, onNotice: (String) -> Unit) {
    if (message.text.isNotEmpty()) CopyChoice(message.text, onNotice, steps::close)
    if (message.isMine) Choice("收回") { steps.step = Step.Unsend }
    else Choice("檢舉") { steps.report("message", message.id) }
}
