package app.dreamer.ui

import androidx.compose.animation.core.EaseInOut
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.StartOffset
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.paging.LoadState
import androidx.paging.compose.LazyPagingItems
import app.dreamer.data.Loaded
import app.dreamer.data.notice
import app.dreamer.engraving.Blank
import app.dreamer.engraving.LocalCalm

private val crescent by lazy(LazyThreadSafetyMode.NONE) {
    PathParser().parsePathString("M8 1.5a6.5 6.5 0 1 1-6.1 8.7A5.2 5.2 0 1 0 8 1.5Z").toPath()
}

@Composable
fun Spinner(modifier: Modifier = Modifier, size: Dp = 16.dp) {
    val color = LocalContentColor.current
    val turn = rememberInfiniteTransition(label = "spinner")
        .animateFloat(0f, 360f, infiniteRepeatable(tween(1000, easing = LinearEasing)), label = "turn")
    Canvas(modifier.size(size).graphicsLayer { rotationZ = turn.value }.semantics { contentDescription = "載入中" }) {
        scale(this.size.width / 16, Offset.Zero) {
            drawCircle(color, 6.5f, Offset(8f, 8f), 0.3f, Stroke(1f))
            drawPath(crescent, color)
        }
    }
}

@Composable
fun Waiting(modifier: Modifier = Modifier) = Box(modifier.fillMaxSize().semantics { contentDescription = "載入中" }, Alignment.Center) {
    val fade = rememberInfiniteTransition(label = "waiting")
        .animateFloat(1f, 0.35f, infiniteRepeatable(tween(900, easing = EaseInOut), RepeatMode.Reverse), label = "fade")
    BakuMark(Modifier.width(80.dp).graphicsLayer { alpha = fade.value }, LocalPalette.current.accent)
}

@Composable
fun Skeleton(modifier: Modifier = Modifier) {
    val palette = LocalPalette.current
    val ground = modifier.clip(Corner).background(palette.lifted.copy(alpha = 0.6f))
    if (LocalCalm.current) return Box(ground)
    val pass = rememberInfiniteTransition(label = "shimmer")
        .animateFloat(-1f, 1f, infiniteRepeatable(tween(2300, easing = EaseInOut)), label = "pass")
    Box(
        ground.drawWithCache {
            val colors = listOf(Color.Transparent, palette.accent.copy(alpha = 0.1f), Color.Transparent)
            val light = Brush.horizontalGradient(colors, 0f, size.width)
            onDrawBehind { translate(size.width * pass.value) { drawRect(light) } }
        },
    )
}

@Composable
fun DreamPulse(text: String? = null, modifier: Modifier = Modifier) =
    Row(modifier, Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
        val transition = rememberInfiniteTransition(label = "pulse")
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            for (delay in listOf(0, 300, 700)) {
                val age = transition.animateFloat(
                    0f, 1f, infiniteRepeatable(tween(700, easing = EaseInOut), RepeatMode.Reverse, StartOffset(delay)), label = "dot",
                )
                Box(
                    Modifier
                        .size(6.dp)
                        .graphicsLayer {
                            translationY = (2 - 5 * age.value).dp.toPx()
                            scaleX = 0.75f + 0.35f * age.value
                            scaleY = scaleX
                            alpha = 0.4f + 0.6f * age.value
                        }
                        .background(LocalPalette.current.accent, CircleShape),
                )
            }
        }
        if (text != null) Dim(text)
    }

@Composable
fun ErrorText(error: String?, modifier: Modifier = Modifier) {
    if (error == null) return
    Text(
        error,
        modifier.settling(error, distance = 8.dp).padding(top = 6.dp).semantics { liveRegion = LiveRegionMode.Assertive },
        Type.small,
        LocalPalette.current.warn,
    )
}

@Composable
fun LoadError(notice: String, onRetry: () -> Unit, modifier: Modifier = Modifier) = Column(
    modifier = modifier.fillMaxWidth().padding(vertical = 40.dp),
    verticalArrangement = Arrangement.spacedBy(16.dp),
    horizontalAlignment = Alignment.CenterHorizontally,
) {
    Text(notice, Modifier.semantics { liveRegion = LiveRegionMode.Assertive }, align = TextAlign.Center)
    Button("重試", onRetry, look = Look.Ghost)
}

@Composable
fun Empty(text: String, modifier: Modifier = Modifier, hint: String? = null, action: @Composable () -> Unit = {}) = Column(
    modifier = modifier.fillMaxWidth().padding(vertical = 24.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
    horizontalAlignment = Alignment.CenterHorizontally,
) {
    Blank()
    Text(text, align = TextAlign.Center)
    if (hint != null) Dim(hint, align = TextAlign.Center)
    action()
}

@Composable
fun <T> LoadedContent(
    loaded: Loaded<T>,
    onRetry: () -> Unit,
    waiting: @Composable () -> Unit = { Box(Modifier.fillMaxWidth().padding(40.dp), Alignment.Center) { DreamPulse() } },
    content: @Composable (T) -> Unit,
) = when (loaded) {
    Loaded.Waiting -> waiting()
    is Loaded.Failed -> LoadError(loaded.notice, onRetry)
    is Loaded.Ready -> content(loaded.value)
}

@Composable
fun PageEnd(items: LazyPagingItems<*>, modifier: Modifier = Modifier) = when (val append = items.loadState.append) {
    is LoadState.Loading -> Box(modifier.fillMaxWidth().padding(24.dp), Alignment.Center) { DreamPulse() }
    is LoadState.Error -> LoadError(append.error.notice, items::retry, modifier)
    is LoadState.NotLoading -> Unit
}
