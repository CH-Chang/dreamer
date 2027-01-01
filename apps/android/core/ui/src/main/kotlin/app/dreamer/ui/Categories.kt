package app.dreamer.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.core.graphics.toColorInt
import app.dreamer.data.Category

class CategoryGlyph internal constructor(val key: String, val label: String, path: String) {
    internal val path by lazy(LazyThreadSafetyMode.NONE) { PathParser().parsePathString(path).toPath() }
}

val categoryGlyphs = listOf(
    CategoryGlyph("moon", "月亮", "M16 4a8.5 8.5 0 1 0 4 12a7 7 0 0 1 -4 -12"),
    CategoryGlyph("star", "星辰", "M12 3l2 6.5l6.5 2l-6.5 2l-2 6.5l-2 -6.5l-6.5 -2l6.5 -2Z"),
    CategoryGlyph("cloud", "雲霧", "M6.5 18h11a4 4 0 0 0 .5 -7.9A5.5 5.5 0 0 0 7.2 8.8A3.8 3.8 0 0 0 6.5 18Z"),
    CategoryGlyph("wave", "潮汐", "M3 10q3 -3 6 0t6 0t6 0M3 15q3 -3 6 0t6 0t6 0"),
    CategoryGlyph("eye", "凝視", "M3 12q4 -6 9 -6t9 6q-4 6 -9 6t-9 -6M12 9a3 3 0 1 0 .1 0"),
    CategoryGlyph("feather", "羽翼", "M19 5c-4.5 .5 -9 3.5 -12 8.5L5 19l5.5 -2c5 -3 8 -7.5 8.5 -12ZM5 19l9 -9"),
    CategoryGlyph("key", "鑰匙", "M8.5 11a4 4 0 1 1 0 .1M12.5 11h8.5M18 11v3.5M15 11v2.5"),
    CategoryGlyph("flame", "微火", "M12 3q5 5.5 5 10a5 5 0 0 1 -10 0q0 -3 2 -6q0 2.5 2 3q0 -3.5 1 -7Z"),
    CategoryGlyph("door", "門扉", "M6 20V6a6 6 0 0 1 12 0v14M4 20h16M14.5 13v1"),
    CategoryGlyph("mountain", "山嶺", "M3 19l6.5 -11l4.5 7l2.5 -4l4.5 8Z"),
    CategoryGlyph("leaf", "枝葉", "M6 19c0 -7 5 -13 13 -13c0 8 -6 13 -13 13ZM6 19l8 -8"),
    CategoryGlyph("hourglass", "沙漏", "M7 4h10M7 20h10M8 4v3q0 3.5 4 5q-4 1.5 -4 5v3M16 4v3q0 3.5 -4 5q4 1.5 4 5v3"),
    CategoryGlyph("compass", "羅盤", "M12 3.5a8.5 8.5 0 1 0 .1 0M15.5 8.5l-2 5l-5 2l2 -5Z"),
    CategoryGlyph("spiral", "漩渦", "M12 12a2 2 0 1 1 2 2a4.5 4.5 0 1 1 3.5 -6a7 7 0 1 1 -11 7"),
    CategoryGlyph("heart", "心緒", "M12 20s-7.5 -4.8 -7.5 -10a4.3 4.3 0 0 1 7.5 -2.8A4.3 4.3 0 0 1 19.5 10c0 5.2 -7.5 10 -7.5 10Z"),
    CategoryGlyph("sun", "晨曦", "M12 8a4 4 0 1 0 .1 0M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"),
)

private val byKey = categoryGlyphs.associateBy(CategoryGlyph::key)

@Composable
fun hued(color: String): Color {
    val palette = LocalPalette.current
    val hue = runCatching { Color(color.toColorInt()) }.getOrNull() ?: return palette.accent
    return if (palette.isDark) hue else lerp(Color.Black, hue, 0.4f)
}

@Composable
fun CategoryIcon(icon: String, name: String, modifier: Modifier = Modifier, size: Dp = 18.dp, color: Color = LocalContentColor.current) {
    val glyph = byKey[icon]
    when {
        icon.isEmpty() -> Sigil(name, modifier, size, color)
        glyph == null -> Text(icon, modifier)
        else -> Canvas(modifier.size(size)) { engraved(glyph.path, 24f, 1.1f, color) }
    }
}

@Composable
fun TagChips(tags: List<String>, categories: List<Category>, modifier: Modifier = Modifier) {
    val shown = categories.filter { it.id in tags }
    if (shown.isEmpty()) return
    FlowRow(modifier, Arrangement.spacedBy(16.dp), Arrangement.spacedBy(4.dp)) {
        for (category in shown) Row(
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CategoryIcon(category.icon, category.name, color = hued(category.color))
            Dim(category.name)
        }
    }
}
