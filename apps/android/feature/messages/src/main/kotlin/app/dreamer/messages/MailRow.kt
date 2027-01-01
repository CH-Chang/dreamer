package app.dreamer.messages

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.offset
import app.dreamer.data.Conversation
import app.dreamer.data.ConversationState
import app.dreamer.data.MatchChat
import app.dreamer.ui.Avatar
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.RowFrame
import app.dreamer.ui.Text
import app.dreamer.ui.Type
import app.dreamer.ui.landing

@Composable
private fun MailRow(
    name: String,
    line: String,
    unread: Int,
    time: String,
    isActive: Boolean,
    modifier: Modifier,
    onClick: () -> Unit,
    seal: @Composable () -> Unit,
) = RowFrame(onClick, modifier) {
    val palette = LocalPalette.current
    val mark = animateFloatAsState(if (isActive) 1f else 0f, landing(), label = "active")
    val frame = Modifier.semantics { selected = isActive }.drawBehind {
        val height = 32.dp.toPx() * mark.value.coerceAtLeast(0f)
        drawRect(palette.accent, Offset(0f, (size.height - height) / 2), Size(2.dp.toPx(), height))
    }
    Row(frame.fillMaxWidth().heightIn(min = 56.dp).startingAt { 16.dp * mark.value }, Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
        seal()
        Column(Modifier.weight(1f)) {
            Text(name, style = Type.strong, maxLines = 1)
            Text(line, style = Type.small, color = if (unread > 0) palette.fore else palette.dim, maxLines = 1)
        }
        Column(Modifier.align(Alignment.Top), Arrangement.spacedBy(2.dp), Alignment.End) {
            Text(shortTime(time), style = Type.small, color = palette.faint)
            if (unread > 0) UnreadMark(unread, "則未讀")
        }
    }
}

private fun Modifier.startingAt(inset: () -> Dp) = layout { measurable, constraints ->
    val start = inset().roundToPx().coerceAtLeast(0)
    val row = measurable.measure(constraints.offset(horizontal = -start))
    layout(row.width + start, row.height) { row.placeRelative(start, 0) }
}

@Composable
internal fun ConversationRow(conversation: Conversation, modifier: Modifier = Modifier, isActive: Boolean = false, onClick: () -> Unit) {
    val person = conversation.person
    val line = if (conversation.state == ConversationState.Requested) "等待對方接受" else conversation.last?.excerpt.orEmpty()
    MailRow(person.name, line, conversation.unread, conversation.updatedAt, isActive, modifier, onClick) {
        Avatar(person.avatarUrl, person.handle, 44.dp)
    }
}

@Composable
internal fun ChatRow(chat: MatchChat, modifier: Modifier = Modifier, isActive: Boolean = false, onClick: () -> Unit) {
    val line = when {
        chat.handle != null -> "已認出彼此"
        !chat.isOpen -> "已結束"
        else -> chat.last?.excerpt ?: "打個招呼吧"
    }
    MailRow(chat.stranger.alias, line, chat.unread, chat.updatedAt, isActive, modifier, onClick) {
        Avatar("", chat.stranger.seed, 44.dp)
    }
}
