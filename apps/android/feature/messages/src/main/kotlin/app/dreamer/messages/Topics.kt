package app.dreamer.messages

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import app.dreamer.ui.Button
import app.dreamer.ui.Chip
import app.dreamer.ui.Look

private val general = listOf(
    "最近一次醒來還記得的夢是什麼？",
    "你有一直重複夢到的地方嗎？",
    "你在夢裡知道自己在作夢嗎？",
    "有沒有一個夢，你希望能再作一次？",
    "你的夢有顏色和聲音嗎？",
    "夢裡最常出現的人，是認識的人嗎？",
)

private const val SHOWN = 3

internal fun topicsFor(omens: List<String>, turn: Int): List<String> {
    val names = omens.map(::omenName)
    val own = names.map { "你夢見${it}的時候，是什麼感覺？" } + names.map { "你第一次夢見${it}是什麼時候？" }
    val topics = List(maxOf(own.size, general.size)) { listOfNotNull(own.getOrNull(it), general.getOrNull(it)) }.flatten()
    return List(SHOWN) { topics[(turn * SHOWN + it) % topics.size] }
}

@Composable
internal fun TopicHints(omens: List<String>, isFirst: Boolean, onPick: (String) -> Unit) {
    var chosen by rememberSaveable { mutableStateOf<Int?>(null) }
    val turn = chosen ?: if (isFirst) 0 else null
    if (turn == null) {
        Button("找話題", { chosen = 0 }, look = Look.Quiet, isSmall = true)
        return
    }
    Row(Modifier.horizontalScroll(rememberScrollState()), Arrangement.spacedBy(6.dp)) {
        for (topic in topicsFor(omens, turn)) Chip(topic, isOutlined = true, onClick = { onPick(topic) })
        Chip("換一批", isOutlined = true, onClick = { chosen = turn + 1 })
    }
}
