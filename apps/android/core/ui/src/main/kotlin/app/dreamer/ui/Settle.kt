package app.dreamer.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.foundation.ScrollState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onPlaced
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.dreamer.engraving.LocalCalm
import kotlinx.coroutines.delay

private val settled = spring<Float>(0.62f, 220f)

@Composable
fun Modifier.settling(key: Any?, after: Int = 0, distance: Dp = 16.dp): Modifier {
    val travel = if (LocalCalm.current) 0.dp else distance
    val age = remember(key) { Animatable(0f) }
    LaunchedEffect(key) {
        delay(after.toLong())
        age.animateTo(1f, settled)
    }
    return graphicsLayer {
        alpha = age.value.coerceIn(0f, 1f)
        translationY = travel.toPx() * (1 - age.value)
    }
}

@Composable
fun Modifier.stickToFoot(scroll: ScrollState): Modifier {
    val foot = remember { mutableFloatStateOf(0f) }
    val height = LocalWindowInfo.current.containerSize.height
    val dock = LocalDock.current
    return onPlaced { foot.floatValue = it.positionInRoot().y + it.size.height + scroll.value }
        .graphicsLayer { translationY = (height - dock.toPx() - foot.floatValue + scroll.value).coerceAtMost(0f) }
}
