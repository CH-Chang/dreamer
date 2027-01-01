package app.dreamer.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.IndicationNodeFactory
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.FocusInteraction
import androidx.compose.foundation.interaction.HoverInteraction
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.geometry.center
import androidx.compose.ui.geometry.lerp
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.ContentDrawScope
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.node.CompositionLocalConsumerModifierNode
import androidx.compose.ui.node.DelegatableNode
import androidx.compose.ui.node.DrawModifierNode
import androidx.compose.ui.node.currentValueOf
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.dreamer.engraving.LocalCalm
import kotlin.math.hypot
import kotlin.math.max
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.filterIsInstance
import kotlinx.coroutines.launch

private const val STRENGTH = 0.24f
private const val FLAT = 0.12f
private const val HOVERED = 0.05f
private const val FOCUSED = 0.1f
private const val SEED = 0.12f
private const val SOLID = 0.62f
private const val ROUND = 1.15f
private const val DIPPED = 0.6f

internal fun reachFrom(at: Offset, size: Size, bleed: Float = 0f) =
    hypot(max(at.x, size.width - at.x) + bleed, max(at.y, size.height - at.y)).coerceAtLeast(1f) / SOLID

internal fun depthFor(width: Float) = 1 - (8 / width.coerceAtLeast(1f)).coerceIn(0.025f, 0.08f)

internal fun radiusAt(reach: Float, grown: Float) = reach * (SEED + (1 - SEED) * grown)

data class InkTouch(private val isRound: Boolean = false, private val bleed: Dp = 0.dp) : IndicationNodeFactory {
    override fun create(interactionSource: InteractionSource): DelegatableNode = InkNode(interactionSource, isRound, bleed)
}

private class Ripple(val press: PressInteraction.Press, val isFlat: Boolean) {
    val grown = Animatable(0f)
    val shown = Animatable(0f)
    private val lifted = CompletableDeferred<Boolean>()

    fun lift(isTap: Boolean) = lifted.complete(isTap)

    suspend fun live() = if (isFlat) {
        shown.snapTo(1f)
        lifted.await()
        delay(Beat.QUICK.toLong())
    } else coroutineScope {
        val growth = launch { grown.animateTo(1f, tween(Beat.LONG, easing = Tide)) }
        val dawn = launch { shown.animateTo(1f, tween(Beat.TOUCH, easing = LinearEasing)) }
        if (lifted.await()) growth.join() else dawn.cancel()
        shown.animateTo(0f, tween(Beat.MEDIUM, easing = LinearEasing))
        growth.cancel()
    }
}

private class InkNode(private val source: InteractionSource, private val isRound: Boolean, private val bleed: Dp) :
    Modifier.Node(), DrawModifierNode, CompositionLocalConsumerModifierNode {
    private val ripples = mutableStateListOf<Ripple>()
    private val rest = Animatable(0f)
    private var brush: Brush? = null
    private var brushed = Color.Unspecified

    override fun onAttach() {
        ripples.clear()
        coroutineScope.launch {
            var hovers = 0
            var focuses = 0
            source.interactions.collect { interaction ->
                when (interaction) {
                    is PressInteraction.Press -> {
                        val ripple = Ripple(interaction, currentValueOf(LocalCalm))
                        ripples += ripple
                        launch {
                            ripple.live()
                            ripples -= ripple
                        }
                    }
                    is PressInteraction.Release -> lift(interaction.press, true)
                    is PressInteraction.Cancel -> lift(interaction.press, false)
                    is HoverInteraction.Enter -> hovers++
                    is HoverInteraction.Exit -> hovers--
                    is FocusInteraction.Focus -> focuses++
                    is FocusInteraction.Unfocus -> focuses--
                }
                val goal = if (focuses > 0) FOCUSED else if (hovers > 0) HOVERED else 0f
                if (goal != rest.targetValue) launch { rest.animateTo(goal, tween(Beat.SHORT)) }
            }
        }
    }

    private fun lift(press: PressInteraction.Press, isTap: Boolean) {
        ripples.firstOrNull { it.press === press }?.lift(isTap)
    }

    override fun ContentDrawScope.draw() {
        drawContent()
        if (rest.value == 0f && ripples.isEmpty()) return
        val palette = currentValueOf(LocalPalette)
        val content = currentValueOf(LocalContentColor)
        val color = if (content == palette.onAccent || content == palette.warn) content else palette.accent
        if (color != brushed) {
            brushed = color
            brush = Brush.radialGradient(0f to color, SOLID to color, 1f to color.copy(alpha = 0f), center = Offset.Zero, radius = 1f)
        }
        if (isRound) spill(color) else {
            val over = bleed.toPx()
            clipRect(left = -over, right = size.width + over) { spill(color) }
        }
    }

    private fun DrawScope.spill(color: Color) {
        val over = bleed.toPx()
        flood(color, over, rest.value)
        for (i in ripples.indices) {
            val ripple = ripples[i]
            val shown = ripple.shown.value
            if (ripple.isFlat) {
                flood(color, over, FLAT * shown)
                continue
            }
            val grown = ripple.grown.value
            val from = ripple.press.pressPosition
            val at = if (isRound) lerp(from, size.center, grown) else from
            val radius = radiusAt(if (isRound) roundness() else reachFrom(at, size, over), grown)
            translate(at.x, at.y) {
                scale(radius, radius, Offset.Zero) { drawCircle(brush!!, 1f, Offset.Zero, STRENGTH * shown) }
            }
        }
    }

    private fun DrawScope.flood(color: Color, over: Float, alpha: Float) = when {
        alpha == 0f -> Unit
        isRound -> drawCircle(color, roundness(), alpha = alpha)
        else -> drawRect(color, Offset(-over, 0f), Size(size.width + over * 2, size.height), alpha)
    }

    private fun DrawScope.roundness() = size.maxDimension / 2 * ROUND
}

@Composable
fun rememberPress(source: InteractionSource): State<Float> {
    val press = remember(source) { Animatable(0f) }
    val isCalm = LocalCalm.current
    LaunchedEffect(source, isCalm) {
        press.snapTo(0f)
        if (isCalm) return@LaunchedEffect
        source.interactions.filterIsInstance<PressInteraction>().collectLatest {
            if (it is PressInteraction.Press) press.animateTo(1f, pressing()) else {
                if (it is PressInteraction.Release && press.value < DIPPED) press.animateTo(1f, tween(Beat.TOUCH))
                press.animateTo(0f, releasing())
            }
        }
    }
    return press.asState()
}

@Composable
private fun Modifier.sinking(source: InteractionSource, shape: Shape?, depth: Float?): Modifier {
    val press = rememberPress(source)
    return graphicsLayer {
        scaleX = 1 - (1 - (depth ?: depthFor(size.width.toDp().value))) * press.value
        scaleY = scaleX
        if (shape != null) {
            this.shape = shape
            clip = true
        }
    }
}

private val bounded = InkTouch()
private val round = InkTouch(isRound = true)

@Composable
fun Modifier.ink(
    shape: Shape? = Corner,
    isEnabled: Boolean = true,
    role: Role? = Role.Button,
    label: String? = null,
    depth: Float? = null,
    onClick: () -> Unit,
): Modifier {
    val source = remember { MutableInteractionSource() }
    val touch = if (shape == null) round else bounded
    return sinking(source, shape, depth).clickable(source, touch, isEnabled, label, role, onClick = onClick)
}

@Composable
fun Modifier.inkHold(
    shape: Shape? = Corner,
    holdLabel: String? = null,
    depth: Float? = null,
    onHold: () -> Unit,
    onDoubleClick: (() -> Unit)? = null,
    onClick: () -> Unit,
): Modifier {
    val source = remember { MutableInteractionSource() }
    return sinking(source, shape, depth).combinedClickable(
        interactionSource = source,
        indication = if (shape == null) round else bounded,
        onLongClickLabel = holdLabel,
        onLongClick = onHold,
        onDoubleClick = onDoubleClick,
        onClick = onClick,
    )
}
