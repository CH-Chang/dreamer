package app.dreamer.social

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import app.dreamer.data.Author
import app.dreamer.data.Person
import app.dreamer.ui.Row
import app.dreamer.ui.Rows
import app.dreamer.ui.SheetFor

internal const val MESSAGE = "message"
private const val COMMENT = "comment"
private const val USER = "user"

data class ReportTarget(val type: String, val target: String)

private enum class Step { Menu, Block, Report }

@Composable
fun ReportSheet(target: ReportTarget?, onClose: () -> Unit) =
    SheetFor(target, onClose, { "檢舉" }) { ReportForm(it, onClose) }

@Composable
fun BlockSheet(person: Person?, onClose: () -> Unit) =
    SheetFor(person, onClose, { "封鎖 ${it.name}" }) { BlockForm(it.handle, onClose) }

@Composable
fun PersonSheet(person: Author?, onClose: () -> Unit, commentId: String? = null) {
    var step by remember(person) { mutableStateOf(Step.Menu) }
    val isComment = remember { mutableStateOf(commentId != null) }
    if (person != null) isComment.value = commentId != null
    val title = { shown: Author ->
        when (step) {
            Step.Menu -> shown.name
            Step.Block -> "封鎖 ${shown.name}"
            Step.Report -> if (isComment.value) "檢舉 ${shown.name} 的留言" else "檢舉 ${shown.name}"
        }
    }
    SheetFor(person, onClose, title) { shown ->
        when (step) {
            Step.Menu -> Rows {
                Row("封鎖") { step = Step.Block }
                Row(if (isComment.value) "檢舉留言" else "檢舉") { step = Step.Report }
            }
            Step.Block -> BlockForm(shown.handle, onClose)
            Step.Report -> {
                val target = remember { if (commentId != null) ReportTarget(COMMENT, commentId) else ReportTarget(USER, shown.handle) }
                ReportForm(target, onClose)
            }
        }
    }
}
