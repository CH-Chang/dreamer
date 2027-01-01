package app.dreamer.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp

data class Choice<T>(val value: T, val label: String, val hint: String? = null)

@Composable
fun <T> ChoiceGroup(
    label: String?,
    value: T,
    choices: List<Choice<T>>,
    modifier: Modifier = Modifier,
    isEnabled: Boolean = true,
    onChange: (T) -> Unit,
) = Column(modifier.alpha(if (isEnabled) 1f else DISABLED)) {
    val palette = LocalPalette.current
    val index = choices.indexOfFirst { it.value == value }
    val place = animateFloatAsState(index.toFloat(), landing(), label = "segment")
    val feel = rememberFeel()
    if (label != null) Dim(label)
    Row(
        Modifier.fillMaxWidth().drawBehind {
            val step = size.width / choices.size
            val inset = 16.dp.toPx()
            drawRect(palette.line, Offset(0f, size.height - 1.dp.toPx()), Size(size.width, 1.dp.toPx()))
            if (index >= 0) drawRect(
                palette.accent,
                Offset(place.value * step + inset, size.height - 2.dp.toPx()),
                Size(step - inset * 2, 2.dp.toPx()),
            )
        },
    ) {
        for (choice in choices) {
            val isChosen = choice.value == value
            val color = tinted(if (isChosen) palette.accent else palette.dim)
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(Corner)
                    .selectable(isChosen, isEnabled, Role.RadioButton) {
                        if (!isChosen) feel(Feel.Step)
                        onChange(choice.value)
                    }
                    .heightIn(min = 44.dp)
                    .padding(horizontal = 8.dp),
                contentAlignment = Alignment.Center,
            ) { Text(choice.label, color, align = TextAlign.Center) }
        }
    }
    choices.getOrNull(index)?.hint?.let { Dim(it, Modifier.padding(top = 6.dp)) }
}

@Composable
fun Tick(isChecked: Boolean, isRound: Boolean = false) {
    val palette = LocalPalette.current
    val fill = animateFloatAsState(if (isChecked) 1f else 0f, popping(), label = "tick")
    Box(
        Modifier.size(20.dp).drawWithCache {
            val ring = Stroke(1.dp.toPx())
            val line = engravedLine(2.dp.toPx())
            val half = ring.width / 2
            val corner = CornerRadius(if (isRound) size.width / 2 else 5.dp.toPx())
            val inner = Size(size.width - ring.width, size.height - ring.width)
            val mark = Path().apply {
                moveTo(size.width * 0.27f, size.height * 0.5f)
                lineTo(size.width * 0.44f, size.height * 0.68f)
                lineTo(size.width * 0.74f, size.height * 0.3f)
            }
            onDrawBehind {
                val shown = fill.value.coerceIn(0f, 1f)
                val grown = 0.3f + 0.7f * fill.value
                if (isRound) drawCircle(palette.accent, 6.dp.toPx() * grown, alpha = shown)
                else scale(grown) { drawRoundRect(palette.accent, cornerRadius = corner, alpha = shown) }
                drawRoundRect(lerp(palette.faint, palette.accent, shown), Offset(half, half), inner, corner, ring)
                if (!isRound) clipRect(right = size.width * shown) { drawPath(mark, palette.onAccent, style = line) }
            }
        },
    )
}

@Composable
fun TickRow(
    isChecked: Boolean,
    onChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
    isRound: Boolean = false,
    isEnabled: Boolean = true,
    content: @Composable () -> Unit,
) {
    val feel = rememberFeel()
    val touch = if (isRound) Modifier.selectable(isChecked, isEnabled, Role.RadioButton) {
        if (!isChecked) feel(Feel.Step)
        onChange(true)
    } else Modifier.toggleable(isChecked, isEnabled, Role.Checkbox) {
        feel(if (it) Feel.On else Feel.Off)
        onChange(it)
    }
    Row(
        modifier = modifier.fillMaxWidth().clip(Corner).then(touch).heightIn(min = 44.dp).alpha(if (isEnabled) 1f else DISABLED),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Tick(isChecked, isRound)
        content()
    }
}

internal class MoonDisc {
    private val disc = Path()
    private val shade = Path()
    private val dark = Path()

    fun DrawScope.drawMoon(center: Offset, radius: Float, fill: Float, light: Color, ground: Color) {
        disc.rewind()
        disc.addOval(Rect(center, radius))
        shade.rewind()
        shade.addOval(Rect(center + Offset(radius * (0.5f + 2 * fill), -radius * 0.12f), radius))
        dark.op(disc, shade, PathOperation.Intersect)
        drawPath(disc, light)
        drawPath(dark, ground)
    }
}

@Composable
fun Switch(isOn: Boolean) {
    val palette = LocalPalette.current
    val fill = animateFloatAsState(if (isOn) 1f else 0f, landing(), label = "switch")
    val moon = remember { MoonDisc() }
    Canvas(Modifier.size(40.dp, 24.dp)) {
        val shown = fill.value.coerceIn(0f, 1f)
        val line = 1.dp.toPx()
        val corner = CornerRadius(12.dp.toPx())
        drawRoundRect(palette.accent, cornerRadius = corner, alpha = 0.1f * shown)
        drawRoundRect(
            color = lerp(palette.edge, palette.accent, shown),
            topLeft = Offset(line / 2, line / 2),
            size = Size(size.width - line, size.height - line),
            cornerRadius = corner,
            style = Stroke(line),
        )
        val center = Offset(12.dp.toPx() + 16.dp.toPx() * fill.value, size.height / 2)
        with(moon) { drawMoon(center, 8.dp.toPx(), fill.value, lerp(palette.edge, palette.leaf, shown), palette.ground) }
    }
}
