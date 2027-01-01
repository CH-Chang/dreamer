package app.dreamer.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ColorProducer
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import app.dreamer.data.Category
import app.dreamer.data.Dream
import app.dreamer.engraving.Cover
import app.dreamer.engraving.coverOf

@Composable
fun DreamPreview(dream: Dream, categories: List<Category>, modifier: Modifier = Modifier, showsDate: Boolean = false) {
    val navigator = LocalNavigator.current
    val palette = LocalPalette.current
    val source = remember { MutableInteractionSource() }
    val press = rememberPress(source)
    val title = remember(press, palette) { ColorProducer { lerp(palette.fore, palette.accent, press.value.coerceIn(0f, 1f)) } }
    Row(
        modifier = modifier
            .fillMaxWidth()
            .clickable(source, rowTouch, role = Role.Button) { navigator.go(Place.Dream(dream.id)) }
            .padding(vertical = 16.dp)
            .graphicsLayer { translationX = 6.dp.toPx() * press.value },
        horizontalArrangement = Arrangement.spacedBy(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val kind = remember(dream.id, dream.title, dream.description) { coverOf(dream.title, dream.description, dream.id) }
        Cover(kind, dream.id, Modifier.size(64.dp, 84.dp))
        Column(Modifier.weight(1f)) {
            Dim((if (showsDate) "${dream.date} · " else "") + summaryOf(dream.kind, dream.visibility))
            Text(dream.title.ifEmpty { "無標題" }, title, style = Type.head)
            Text(dream.description, color = palette.dim, maxLines = 1)
            TagChips(dream.tags, categories)
        }
    }
}

@Composable
fun DreamListSkeleton() = Column {
    repeat(3) {
        Row(
            Modifier.fillMaxWidth().padding(vertical = 16.dp),
            Arrangement.spacedBy(16.dp),
            Alignment.CenterVertically,
        ) {
            Skeleton(Modifier.size(64.dp, 84.dp))
            Column(Modifier.weight(1f), Arrangement.spacedBy(10.dp)) {
                Skeleton(Modifier.size(96.dp, 12.dp))
                Skeleton(Modifier.size(160.dp, 18.dp))
                Skeleton(Modifier.fillMaxWidth().padding(end = 24.dp).size(200.dp, 12.dp))
            }
        }
    }
}
