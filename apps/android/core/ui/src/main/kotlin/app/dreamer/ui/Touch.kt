package app.dreamer.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.IndicationNodeFactory
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.drawscope.ContentDrawScope
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.node.CompositionLocalConsumerModifierNode
import androidx.compose.ui.node.DelegatableNode
import androidx.compose.ui.node.DrawModifierNode
import androidx.compose.ui.node.currentValueOf
import androidx.compose.ui.semantics.Role
import kotlin.math.hypot
import kotlin.math.max
import kotlinx.coroutines.launch

private const val SPREAD_MS = 320
private const val PRESS_MS = 180
private const val STRENGTH = 0.3f

internal object InkTouch : IndicationNodeFactory {
    override fun create(interactionSource: InteractionSource): DelegatableNode = InkNode(interactionSource)
    override fun hashCode() = 1
    override fun equals(other: Any?) = other === this
}

private class InkNode(private val source: InteractionSource) :
    Modifier.Node(), DrawModifierNode, CompositionLocalConsumerModifierNode {
    private val spread = Animatable(1f)
    private var at = Offset.Zero

    override fun onAttach() {
        coroutineScope.launch {
            source.interactions.collect { interaction ->
                if (interaction !is PressInteraction.Press) return@collect
                at = interaction.pressPosition
                launch {
                    spread.snapTo(0f)
                    spread.animateTo(1f, tween(SPREAD_MS, easing = EaseOut))
                }
            }
        }
    }

    override fun ContentDrawScope.draw() {
        drawContent()
        val age = spread.value
        if (age >= 1f) return
        val colour = currentValueOf(LocalContentColor)
        val reach = hypot(max(at.x, size.width - at.x), max(at.y, size.height - at.y)).coerceAtLeast(1f)
        val brush = Brush.radialGradient(listOf(colour, Color.Transparent), at, reach)
        drawCircle(brush, reach * age, at, alpha = STRENGTH * (1 - age))
    }
}

@Composable
private fun Modifier.sinking(source: InteractionSource, depth: Float): Modifier {
    val isPressed by source.collectIsPressedAsState()
    val scale = animateFloatAsState(if (isPressed) depth else 1f, tween(PRESS_MS), label = "press")
    return graphicsLayer {
        scaleX = scale.value
        scaleY = scale.value
    }
}

@Composable
fun Modifier.ink(
    shape: Shape = Corner,
    isEnabled: Boolean = true,
    role: Role? = Role.Button,
    label: String? = null,
    depth: Float = 0.98f,
    onClick: () -> Unit,
): Modifier {
    val source = remember { MutableInteractionSource() }
    return sinking(source, depth).clip(shape).clickable(source, InkTouch, isEnabled, label, role, onClick = onClick)
}

@Composable
fun Modifier.inkHold(
    shape: Shape = Corner,
    holdLabel: String? = null,
    depth: Float = 0.98f,
    onHold: () -> Unit,
    onDoubleClick: (() -> Unit)? = null,
    onClick: () -> Unit,
): Modifier {
    val source = remember { MutableInteractionSource() }
    return sinking(source, depth).clip(shape).combinedClickable(
        interactionSource = source,
        indication = InkTouch,
        onLongClickLabel = holdLabel,
        onLongClick = onHold,
        onDoubleClick = onDoubleClick,
        onClick = onClick,
    )
}
