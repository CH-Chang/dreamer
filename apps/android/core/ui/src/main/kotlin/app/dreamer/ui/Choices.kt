package app.dreamer.ui

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathOperation
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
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
    val place = animateFloatAsState(index.toFloat(), tween(500, easing = Tide), label = "segment")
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
            val color by animateColorAsState(if (choice.value == value) palette.accent else palette.dim, tween(180), label = "choice")
            val source = remember { MutableInteractionSource() }
            Box(
                modifier = Modifier
                    .weight(1f)
                    .clip(Corner)
                    .selectable(choice.value == value, source, InkTouch, isEnabled, Role.RadioButton) { onChange(choice.value) }
                    .heightIn(min = 44.dp)
                    .padding(horizontal = 8.dp),
                contentAlignment = Alignment.Center,
            ) { Text(choice.label, color = color, align = TextAlign.Center) }
        }
    }
    choices.getOrNull(index)?.hint?.let { Dim(it, Modifier.padding(top = 6.dp)) }
}

@Composable
fun Tick(isChecked: Boolean, isRound: Boolean = false) {
    val palette = LocalPalette.current
    val fill by animateFloatAsState(if (isChecked) 1f else 0f, tween(240, easing = Tide), label = "tick")
    val shape = if (isRound) CircleShape else RoundedCornerShape(5.dp)
    Box(Modifier.size(20.dp).border(1.dp, if (isChecked) palette.accent else palette.faint, shape), Alignment.Center) {
        Box(
            Modifier
                .size(if (isRound) 12.dp else 20.dp)
                .graphicsLayer {
                    alpha = fill
                    scaleX = 0.3f + 0.7f * fill
                    scaleY = 0.3f + 0.7f * fill
                }
                .background(palette.accent, shape),
        )
        if (!isRound) Canvas(Modifier.size(20.dp)) {
            val mark = Path().apply {
                moveTo(size.width * 0.27f, size.height * 0.5f)
                lineTo(size.width * 0.44f, size.height * 0.68f)
                lineTo(size.width * 0.74f, size.height * 0.3f)
            }
            clipRect(right = size.width * fill) { drawPath(mark, palette.onAccent, style = engravedLine(2.dp.toPx())) }
        }
    }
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
    val source = remember { MutableInteractionSource() }
    val touch = if (isRound) {
        Modifier.selectable(isChecked, source, InkTouch, isEnabled, Role.RadioButton) { onChange(true) }
    } else {
        Modifier.toggleable(isChecked, source, InkTouch, isEnabled, Role.Checkbox, onChange)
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

@Composable
fun Switch(isOn: Boolean) {
    val palette = LocalPalette.current
    val shift = animateDpAsState(if (isOn) 16.dp else 0.dp, tween(600, easing = Tide), label = "switch")
    val fill = animateFloatAsState(if (isOn) 1f else 0f, tween(600, easing = Tide), label = "switch")
    val shape = RoundedCornerShape(12.dp)
    Canvas(
        Modifier
            .size(40.dp, 24.dp)
            .background(palette.accent.copy(alpha = if (isOn) 0.1f else 0f), shape)
            .border(1.dp, if (isOn) palette.accent else palette.edge, shape),
    ) {
        val radius = 8.dp.toPx()
        val center = Offset(12.dp.toPx() + shift.value.toPx(), size.height / 2)
        val disc = Path().apply { addOval(Rect(center, radius)) }
        drawPath(disc, if (isOn) palette.leaf else palette.edge)
        val shade = Path().apply {
            addOval(Rect(center + Offset(radius * (0.5f + 2 * fill.value), -radius * 0.12f), radius))
        }
        drawPath(Path.combine(PathOperation.Intersect, disc, shade), palette.ground)
    }
}
