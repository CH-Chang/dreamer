package app.dreamer.messages

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.dreamer.ui.Beat
import app.dreamer.ui.Corner
import app.dreamer.ui.Dim
import app.dreamer.ui.Glyph
import app.dreamer.ui.Icon
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Text
import app.dreamer.ui.Tide
import app.dreamer.ui.Type
import app.dreamer.ui.ink
import app.dreamer.ui.popping

private const val COLUMNS = 4
private val pickStyle = Type.body.copy(fontSize = 14.sp, lineHeight = 21.sp)

internal data class Pick<T>(val value: T, val label: String, val glyph: Glyph? = null)

@Composable
internal fun <T> Picks(
    label: String,
    choices: List<Pick<T>>,
    picked: List<T>,
    modifier: Modifier = Modifier,
    isEnabled: Boolean = true,
    all: Pick<Unit>? = null,
    onAll: () -> Unit = {},
    onPick: (T) -> Unit,
) = Column(modifier.fillMaxWidth().alpha(if (isEnabled) 1f else 0.55f), Arrangement.spacedBy(8.dp)) {
    val chosen: List<Any?> = picked
    val shown = buildList<Pick<*>> {
        if (all != null) add(all)
        addAll(choices)
    }
    Dim(label)
    for (line in shown.chunked(COLUMNS)) {
        Row(Modifier.fillMaxWidth().height(IntrinsicSize.Max), Arrangement.spacedBy(8.dp)) {
            for (pick in line) {
                val isAll = pick === all
                val isPicked = if (isAll) picked.isEmpty() else pick.value in chosen
                PickChip(pick, isPicked, isEnabled, Modifier.weight(1f).fillMaxHeight()) {
                    if (isAll) onAll() else onPick(choices.first { it === pick }.value)
                }
            }
            repeat(COLUMNS - line.size) { Spacer(Modifier.weight(1f)) }
        }
    }
}

@Composable
private fun PickChip(pick: Pick<*>, isPicked: Boolean, isEnabled: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val palette = LocalPalette.current
    val color by animateColorAsState(if (isPicked) palette.accentBright else palette.dim, tween(Beat.SHORT), label = "pick")
    val ground by animateColorAsState(if (isPicked) palette.glow else palette.glow.copy(alpha = 0f), tween(Beat.MEDIUM, easing = Tide), label = "pick")
    val growth = animateFloatAsState(if (isPicked) 1.12f else 1f, popping(), label = "pick")
    Column(
        modifier = modifier
            .ink(isEnabled = isEnabled, onClick = onClick)
            .background(ground, Corner)
            .border(1.dp, if (isPicked) palette.accent.copy(alpha = 0.38f) else palette.edge, Corner)
            .semantics { selected = isPicked }
            .heightIn(min = if (pick.glyph == null) 44.dp else 88.dp)
            .padding(4.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (pick.glyph != null) Icon(
            glyph = pick.glyph,
            modifier = Modifier.graphicsLayer {
                scaleX = growth.value
                scaleY = growth.value
            },
            size = 30.dp,
            color = color,
        )
        Text(pick.label, style = pickStyle, color = color, align = TextAlign.Center)
    }
}
