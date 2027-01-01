package app.dreamer.messages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.unit.dp
import app.dreamer.data.MatchChat
import app.dreamer.data.MatchDream
import app.dreamer.data.MatchTraits
import app.dreamer.ui.Dim
import app.dreamer.ui.Heading
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Text
import app.dreamer.ui.dateLabel
import java.time.LocalDate

@Composable
internal fun StarChart(chat: MatchChat) = Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(20.dp)) {
    Constellation(chat.code, chat.stage)
    Dim("兩人都說過話，就算一個來回。")
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
        Chapter(chat, 1, "相像的夢") {
            Text(chat.stranger.likeness.label)
            Facts(chat.stranger)
            Omens("都夢見過", chat.stranger.omens)
        }
        Chapter(chat, 2, "最像的一對夢") {
            val dreams = chat.dreams
            if (dreams == null) Gone() else {
                Dream("你的夢", dreams.mine)
                Dream("對方的夢", dreams.theirs)
            }
        }
        Chapter(chat, 3, "常夢見的") { chat.traits?.let { Traits(it) } ?: Gone() }
        Chapter(chat, 4, "認出彼此") { Text(chat.progress) }
    }
}

@Composable
private fun Chapter(chat: MatchChat, at: Int, title: String, content: @Composable ColumnScope.() -> Unit) {
    val palette = LocalPalette.current
    val isOpen = chat.stage >= at
    val edge = if (isOpen) palette.accent else palette.line
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .drawBehind { drawRect(edge, size = Size(1.dp.toPx(), size.height)) }
            .padding(start = 16.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Heading(title)
        when {
            isOpen -> content()
            chat.stage == at - 1 -> Dim("再聊 ${chat.left} 個來回就會打開")
            else -> Dim("還在後面")
        }
    }
}

@Composable
private fun Gone() = Dim("現在看不到了。")

@Composable
private fun Traits(traits: MatchTraits) {
    val later = Modifier.padding(top = 12.dp)
    Dim("對方")
    Omens("對方常夢見的", traits.theirs)
    Dim("你", later)
    Omens("你常夢見的", traits.mine)
    if (traits.bio.isEmpty()) return
    Dim("對方的自我介紹", later)
    Text(traits.bio)
}

@Composable
private fun Dream(label: String, dream: MatchDream) = Column(Modifier.padding(vertical = 8.dp), Arrangement.spacedBy(4.dp)) {
    Dim("$label，${dateLabel(LocalDate.parse(dream.date))}")
    if (dream.title.isNotEmpty()) Heading(dream.title)
    Text(dream.description)
}
