package app.dreamer.messages

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.dreamer.data.Unread
import app.dreamer.ui.Heading
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Rule
import app.dreamer.ui.Text
import app.dreamer.ui.Tide
import app.dreamer.ui.Type
import app.dreamer.ui.ink

internal enum class MailTab(val label: String, val unit: String) {
    Open("訊息", "個未讀的對話"),
    Requests("訊息請求", "個未讀的對話"),
    Matches("夢友", "個新消息"),
}

private fun Unread.of(tab: MailTab) = when (tab) {
    MailTab.Open -> open
    MailTab.Requests -> requests
    MailTab.Matches -> matches
}

private val markStyle = Type.strong.copy(fontSize = 12.sp, lineHeight = 14.sp)

@Composable
internal fun UnreadMark(count: Int, unit: String) {
    val palette = LocalPalette.current
    val shown = if (count > 99) "99+" else "$count"
    Box(
        modifier = Modifier
            .clearAndSetSemantics { contentDescription = "$shown $unit" }
            .background(palette.accent, RoundedCornerShape(10.dp))
            .defaultMinSize(20.dp, 20.dp)
            .padding(horizontal = 5.dp),
        contentAlignment = Alignment.Center,
    ) { Text(shown, style = markStyle, color = palette.onAccent) }
}

@Composable
internal fun MailTabs(active: MailTab, unread: Unread, modifier: Modifier = Modifier, onChange: (MailTab) -> Unit) =
    Column(modifier) {
        Heading("訊息", style = Type.title)
        FlowRow(Modifier.padding(top = 16.dp), horizontalArrangement = Arrangement.spacedBy(24.dp)) {
            for (tab in MailTab.entries) TabButton(tab, tab == active, unread.of(tab)) { onChange(tab) }
        }
        Rule()
    }

@Composable
private fun TabButton(tab: MailTab, isActive: Boolean, count: Int, onClick: () -> Unit) {
    val palette = LocalPalette.current
    val color by animateColorAsState(if (isActive) palette.fore else palette.dim, tween(200), label = "tab")
    val reach = animateFloatAsState(if (isActive) 1f else 0f, tween(400, easing = Tide), label = "tab")
    Row(
        modifier = Modifier
            .ink(role = Role.Tab, onClick = onClick)
            .semantics { selected = isActive }
            .heightIn(min = 44.dp)
            .drawBehind {
                val line = 2.dp.toPx()
                drawRect(palette.accent, Offset(0f, size.height - line), Size(size.width * reach.value, line))
            },
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(tab.label, color = color)
        if (count > 0) UnreadMark(count, tab.unit)
    }
}
