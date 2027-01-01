package app.dreamer.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.GenericShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.dreamer.engraving.LocalScene
import kotlinx.coroutines.delay

enum class Look { Primary, Ghost, Quiet, Danger }

internal const val DISABLED = 0.55f
private const val DONE_MS = 700L

internal val StarShape = GenericShape { size, _ ->
    val points = listOf(0.5f to 0f, 0.59f to 0.41f, 1f to 0.5f, 0.59f to 0.59f, 0.5f to 1f, 0.41f to 0.59f, 0f to 0.5f, 0.41f to 0.41f)
    points.forEachIndexed { i, (x, y) ->
        if (i == 0) moveTo(x * size.width, y * size.height) else lineTo(x * size.width, y * size.height)
    }
    close()
}

@Composable
fun Button(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    look: Look = Look.Primary,
    glyph: Glyph? = null,
    isBusy: Boolean = false,
    isEnabled: Boolean = true,
    hasFailed: Boolean = false,
    isSmall: Boolean = false,
) {
    val palette = LocalPalette.current
    val color = when (look) {
        Look.Primary -> palette.onAccent
        Look.Ghost -> palette.fore
        Look.Quiet -> palette.dim
        Look.Danger -> palette.warn
    }
    val ring = when (look) {
        Look.Ghost -> Modifier.border(1.dp, palette.edge, Corner)
        Look.Danger -> Modifier.border(1.dp, palette.warn.copy(alpha = 0.5f), Corner)
        Look.Primary -> Modifier.background(palette.accent, Corner)
        Look.Quiet -> Modifier
    }
    val style = Type.strong.copy(
        fontSize = if (isSmall) 14.sp else 15.sp,
        lineHeight = 21.sp,
        fontWeight = if (look == Look.Quiet) FontWeight.Normal else FontWeight.Medium,
    )
    val inset = if (look == Look.Quiet) 10.dp else if (isSmall) 14.dp else 20.dp
    var center by remember { mutableStateOf(Offset.Zero) }
    val isDone = rememberDone(isBusy, hasFailed) { center }
    val shown = animateFloatAsState(if (isBusy || isDone) 0f else 1f, tween(Beat.SHORT), label = "label")
    CompositionLocalProvider(LocalContentColor provides color) {
        Box(
            modifier = modifier
                .onGloballyPositioned { center = it.boundsInWindow().center }
                .ink(isEnabled = isEnabled && !isBusy, onClick = onClick)
                .then(ring)
                .alpha(if (isEnabled || isBusy) 1f else DISABLED)
                .heightIn(min = 44.dp)
                .padding(horizontal = inset, vertical = 6.dp),
            contentAlignment = Alignment.Center,
        ) {
            Row(
                modifier = Modifier.graphicsLayer { alpha = shown.value },
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (glyph != null) Icon(glyph)
                Text(label, style = style, align = TextAlign.Center)
            }
            if (isBusy) Spinner()
            if (isDone) Star(22.dp)
        }
    }
}

@Composable
private fun rememberDone(isBusy: Boolean, hasFailed: Boolean, center: () -> Offset): Boolean {
    val scene = LocalScene.current
    val feel = rememberFeel()
    val failed by rememberUpdatedState(hasFailed)
    var wasBusy by remember { mutableStateOf(false) }
    var isDone by remember { mutableStateOf(false) }
    LaunchedEffect(isBusy) {
        if (wasBusy && !isBusy && !failed) {
            isDone = true
            feel(Feel.Done)
            scene.pulse(center(), 0.8)
            delay(DONE_MS)
            isDone = false
        }
        wasBusy = isBusy
    }
    return isDone
}

@Composable
private fun Star(size: Dp) {
    val birth = remember { Animatable(0f) }
    LaunchedEffect(Unit) { birth.animateTo(1f, popping()) }
    Box(
        Modifier
            .size(size)
            .graphicsLayer {
                scaleX = birth.value
                scaleY = birth.value
                alpha = birth.value.coerceIn(0f, 1f)
                rotationZ = -90 * (1 - birth.value)
            }
            .background(LocalContentColor.current, StarShape),
    )
}

@Composable
fun IconButton(
    glyph: Glyph,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    isEnabled: Boolean = true,
    isSelected: Boolean = false,
    color: Color = LocalContentColor.current,
    badge: @Composable BoxScope.() -> Unit = {},
) = CompositionLocalProvider(LocalContentColor provides color) {
    Box(
        modifier = modifier
            .ink(null, isEnabled, depth = 0.86f, onClick = onClick)
            .size(44.dp)
            .alpha(if (isEnabled) 1f else DISABLED)
            .semantics {
                contentDescription = label
                if (isSelected) selected = true
            },
        contentAlignment = Alignment.Center,
    ) {
        Icon(glyph)
        badge()
    }
}

@Composable
fun Actions(modifier: Modifier = Modifier, content: @Composable () -> Unit) = FlowRow(
    modifier = modifier.fillMaxWidth(),
    horizontalArrangement = Arrangement.spacedBy(12.dp, Alignment.End),
    verticalArrangement = Arrangement.spacedBy(12.dp),
) { content() }

@Composable
fun BackButton(onClick: () -> Unit, label: String = "返回", modifier: Modifier = Modifier) =
    Button(label, onClick, modifier.offset(x = (-10).dp), Look.Quiet, Glyph.Back)

@Composable
fun Chip(
    label: String,
    modifier: Modifier = Modifier,
    isSelected: Boolean = false,
    isOutlined: Boolean = false,
    isEnabled: Boolean = true,
    onClick: () -> Unit,
    lead: @Composable () -> Unit = {},
) {
    val palette = LocalPalette.current
    val ground = animateFloatAsState(if (isSelected) 1f else 0f, tween(Beat.MEDIUM, easing = Tide), label = "chip")
    val color = if (isSelected) palette.accentBright else palette.dim
    val ring = if (isSelected) palette.accent.copy(alpha = 0.38f) else if (isOutlined) palette.edge else Color.Transparent
    CompositionLocalProvider(LocalContentColor provides color) {
        Row(
            modifier = modifier
                .ink(isEnabled = isEnabled, onClick = onClick)
                .drawBehind { drawRect(palette.glow, alpha = ground.value) }
                .border(1.dp, ring, Corner)
                .alpha(if (isEnabled) 1f else DISABLED)
                .heightIn(min = 44.dp)
                .semantics { selected = isSelected }
                .padding(horizontal = 13.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            lead()
            Text(label, tinted(color), style = Type.body.copy(fontSize = 14.sp), align = TextAlign.Center)
        }
    }
}
