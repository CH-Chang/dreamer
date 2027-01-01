package app.dreamer.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorProducer
import androidx.compose.ui.platform.LocalView
import androidx.core.view.HapticFeedbackConstantsCompat
import androidx.core.view.ViewCompat

object Beat {
    const val TOUCH = 80
    const val QUICK = 120
    const val SHORT = 180
    const val MEDIUM = 280
    const val LONG = 400
    const val SLOW = 600
}

val Tide = CubicBezierEasing(0.22f, 0.8f, 0.2f, 1f)
val Swift = CubicBezierEasing(0.16f, 1f, 0.3f, 1f)

internal fun <T> pressing() = spring<T>(1f, 1200f)
fun <T> popping() = spring<T>(0.55f, 500f)
fun <T> landing(threshold: T? = null) = spring(0.9f, 380f, threshold)

enum class Feel(internal val constant: Int) {
    On(HapticFeedbackConstantsCompat.TOGGLE_ON),
    Off(HapticFeedbackConstantsCompat.TOGGLE_OFF),
    Step(HapticFeedbackConstantsCompat.SEGMENT_TICK),
    Snap(HapticFeedbackConstantsCompat.GESTURE_THRESHOLD_ACTIVATE),
    Done(HapticFeedbackConstantsCompat.CONFIRM),
}

@Composable
fun rememberFeel(): (Feel) -> Unit {
    val view = LocalView.current
    return remember<(Feel) -> Unit>(view) { { feel -> ViewCompat.performHapticFeedback(view, feel.constant) } }
}

@Composable
fun tinted(color: Color): ColorProducer {
    val shown = animateColorAsState(color, tween(Beat.SHORT), label = "tint")
    return remember(shown) { ColorProducer { shown.value } }
}

@Composable
fun Rolling(count: Int, modifier: Modifier = Modifier, content: @Composable (Int) -> Unit) = AnimatedContent(
    targetState = count,
    modifier = modifier,
    transitionSpec = {
        val way = if (targetState > initialState) 1 else -1
        val enter = fadeIn(tween(Beat.SHORT)) + slideInVertically(tween(Beat.MEDIUM, easing = Tide)) { it * way }
        val exit = fadeOut(tween(Beat.QUICK)) + slideOutVertically(tween(Beat.MEDIUM, easing = Tide)) { -it * way }
        enter togetherWith exit
    },
    contentAlignment = Alignment.Center,
    label = "count",
) { content(it) }
