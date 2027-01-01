package app.dreamer.dream

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import app.dreamer.data.Change
import app.dreamer.data.Dream
import app.dreamer.data.EditLog
import app.dreamer.data.Visibility
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.LoadedContent
import app.dreamer.ui.LocalCapabilities
import app.dreamer.ui.LocalNavigator
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.MessageBox
import app.dreamer.ui.Place
import app.dreamer.ui.Row
import app.dreamer.ui.Rows
import app.dreamer.ui.Rule
import app.dreamer.ui.Text
import app.dreamer.ui.localTime
import app.dreamer.ui.share

private val labels = mapOf(
    "title" to "標題",
    "title_candidates" to "候選標題",
    "description" to "內文",
    "tags" to "標籤",
    "visibility" to "公開設定",
    "kind" to "時間",
)
private val values = mapOf("public" to "公開", "private" to "私人", "night" to "夜裡", "nap" to "午睡")
private val kinds = mapOf("comic" to "漫畫", "video" to "影片")
private val withoutValues = setOf("tags", "title_candidates")

internal fun shareText(dream: Dream, link: String) = "我做了一個夢⋯\n${dream.description.take(100)}\n\n#夢貘\n$link"

private fun named(value: String) = values[value] ?: value.ifEmpty { "空白" }

@Composable
internal fun DreamActions(dream: Dream, comic: String?, viewModel: DreamViewModel, onEdit: () -> Unit) {
    val isShared = LocalCapabilities.current.sharing && dream.visibility == Visibility.Public
    if (!dream.isMine && !isShared) return
    val context = LocalContext.current
    val navigator = LocalNavigator.current
    val delete = remember { viewModel.action() }
    val deletion by delete.state.collectAsStateWithLifecycle()
    var showsHistory by remember { mutableStateOf(false) }
    var isDeleting by remember { mutableStateOf(false) }

    Rows {
        if (isShared) Row("分享", glyph = Glyph.Share) { context.share(shareText(dream, viewModel.link())) }
        if (!dream.isMine) return@Rows
        Row("編輯", glyph = Glyph.Edit, onClick = onEdit)
        Row("編輯紀錄", glyph = Glyph.History, isExpanded = showsHistory) { showsHistory = !showsHistory }
        AnimatedVisibility(showsHistory) { EditHistory(viewModel) }
        PostcardRow(dream, comic)
        KeepsakeRow(dream, viewModel)
        Row("刪除", glyph = Glyph.Trash, isWarning = true) { isDeleting = true }
    }
    MessageBox(
        isOpen = isDeleting,
        title = "刪除夢境",
        message = "作品紀錄、留言與編輯紀錄會一起刪除，而且無法復原。",
        confirm = "刪除",
        isBusy = deletion.isBusy,
        error = deletion.notice,
        onConfirm = {
            delete.run {
                viewModel.delete()
                navigator.go(Place.Calendar)
            }
        },
        onCancel = { isDeleting = false },
    )
}

@Composable
private fun EditHistory(viewModel: DreamViewModel) {
    val loaded by viewModel.history.collectAsStateWithLifecycle()
    LoadedContent(loaded, viewModel::retry) { logs ->
        if (logs.isEmpty()) return@LoadedContent Text("還沒有編輯紀錄", Modifier.padding(vertical = 12.dp), color = LocalPalette.current.dim)
        Column(Modifier.heightIn(max = 320.dp).verticalScroll(rememberScrollState()).padding(end = 12.dp)) {
            for (log in logs) LogEntry(log)
        }
    }
}

@Composable
private fun LogEntry(log: EditLog) {
    Column(Modifier.padding(vertical = 12.dp), Arrangement.spacedBy(4.dp)) {
        Dim(localTime(log.createdAt))
        for ((field, change) in log.changes) ChangeText(field, change)
    }
    Rule()
}

@Composable
private fun ChangeText(field: String, change: Change) {
    val lost = kinds[change.from]
    if (field == "lost" && lost != null) return Text("${lost}已遺失，在 Google 雲端硬碟找不到檔案")
    val accent = LocalPalette.current.accent
    Text(
        buildAnnotatedString {
            withStyle(SpanStyle(accent)) { append(labels[field] ?: field) }
            append(if (field in withoutValues) " 已變更" else " 從「${named(change.from)}」改為「${named(change.to)}」")
        },
    )
}
