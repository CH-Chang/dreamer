package app.dreamer.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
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
import androidx.compose.ui.unit.dp

@Composable
fun Modifier.settling(key: Any?, lasts: Int = Beat.SLOW, after: Int = 0): Modifier {
    val age = remember(key) { Animatable(0f) }
    LaunchedEffect(key) { age.animateTo(1f, tween(lasts, after, Tide)) }
    return graphicsLayer {
        alpha = age.value
        translationY = 8.dp.toPx() * (1 - age.value)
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
