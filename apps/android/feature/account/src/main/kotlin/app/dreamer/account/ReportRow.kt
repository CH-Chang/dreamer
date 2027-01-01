package app.dreamer.account

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import app.dreamer.data.Author
import app.dreamer.data.ReportView
import app.dreamer.data.ReportedFile
import app.dreamer.social.reportReasons
import app.dreamer.ui.Button
import app.dreamer.ui.Dim
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Look
import app.dreamer.ui.Place
import app.dreamer.ui.Rule
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.ink
import app.dreamer.ui.localTime

private const val GONE = "已離開的使用者"
private val typeNames = mapOf("user" to "使用者", "comment" to "留言", "message" to "訊息", "match" to "匿名聊天")
private val fileNames = mapOf("image" to "圖片", "video" to "影片", "audio" to "音訊")

private val ReportedFile.label get() = if (once) "只能看一次的照片" else "${fileNames[kind].orEmpty()} $name"

@Composable
internal fun ReportRow(report: ReportView, onResolve: () -> Unit) = Stack(8.dp, Modifier.padding(top = 16.dp)) {
    val navigator = LocalNavigator.current
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
        Text("${typeNames[report.type].orEmpty()}，${reportReasons[report.reason].orEmpty()}", Modifier.weight(1f), Type.strong)
        Dim(localTime(report.createdAt))
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
        Party("被檢舉", report.reported)
        Party("檢舉人", report.reporter)
    }
    report.message?.let { message ->
        Quote {
            Text(message.text)
            message.attachment?.let { Dim("附件：${it.label}") }
        }
    }
    report.comment?.let { comment ->
        Quote { Text(comment.text) }
        Button(
            label = "前往夢境",
            onClick = { navigator.go(Place.Dream(comment.dreamId)) },
            modifier = Modifier.offset(x = (-10).dp),
            look = Look.Quiet,
            isSmall = true,
        )
    }
    if (report.note.isNotEmpty()) Text("補充說明：${report.note}")
    val name = report.reported?.let { "@${it.handle}" } ?: GONE
    Button(
        label = "處理完成",
        onClick = onResolve,
        modifier = Modifier.semantics { contentDescription = "處理完成 $name 的檢舉" },
        look = Look.Ghost,
        isSmall = true,
    )
    Rule(Modifier.padding(top = 8.dp))
}

@Composable
private fun Party(label: String, person: Author?) = Row(
    Modifier.heightIn(min = 44.dp),
    Arrangement.spacedBy(8.dp),
    Alignment.CenterVertically,
) {
    val navigator = LocalNavigator.current
    Dim(label)
    if (person == null) Text(GONE)
    else Text(
        "@${person.handle}",
        Modifier.ink { navigator.go(Place.Person(person.handle)) },
        Type.body.copy(textDecoration = TextDecoration.Underline),
    )
}

@Composable
private fun Quote(content: @Composable () -> Unit) {
    val color = LocalPalette.current.accent.copy(alpha = 0.4f)
    Column(
        Modifier.drawBehind { drawRect(color, size = Size(1.dp.toPx(), size.height)) }.padding(start = 16.dp),
    ) { content() }
}
