package app.dreamer.messages

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import app.dreamer.engraving.LocalCalm
import app.dreamer.engraving.hashOf
import app.dreamer.engraving.seeded
import app.dreamer.ui.LocalPalette
import app.dreamer.ui.Tide
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.roundToInt

private const val HALF = 6
private const val COUNT = HALF * 2
private const val WIDTH = 200f
private const val HEIGHT = 56f
private const val SHOW_MS = 2600
private const val BREATH = 4.7
private const val TURN_SHIFT = 1.3
private val litAt = listOf(0, 1, 3, 5, 6)
private val star by lazy(LazyThreadSafetyMode.NONE) {
    PathParser().parsePathString("M0-5Q.7-.7 5 0Q.7.7 0 5Q-.7.7-5 0Q-.7-.7 0-5Z").toPath()
}

internal data class Star(val at: Offset, val size: Float)

internal fun starsOf(seed: String): List<Star> {
    val random = seeded(hashOf(seed))
    val step = (WIDTH - 20) / (COUNT - 1)
    return List(COUNT) {
        val x = (10 + it * step + (random() - 0.5) * 7).roundToInt().toFloat()
        val y = (9 + random() * (HEIGHT - 18)).roundToInt().toFloat()
        Star(Offset(x, y), (0.8 + random() * 0.7).toFloat())
    }
}

private fun turnOf(index: Int) = minOf(index, COUNT - 1 - index)

private fun isLit(index: Int, stage: Int) = turnOf(index) < litAt[stage.coerceIn(0, litAt.lastIndex)]

private fun isLinked(index: Int, stage: Int, isJoined: Boolean) =
    if (index == HALF - 1) isJoined else isLit(index, stage) && isLit(index + 1, stage)

@Composable
internal fun Constellation(seed: String, stage: Int, modifier: Modifier = Modifier, isJoined: Boolean = false) {
    val palette = LocalPalette.current
    val isCalm = LocalCalm.current
    val stars = remember(seed) { starsOf(seed) }
    var former by remember(seed) { mutableIntStateOf(stage) }
    val clock = remember(seed, stage) { Animatable(if (!isCalm && (isJoined || stage != former)) 0f else 1f) }
    LaunchedEffect(clock) {
        clock.animateTo(1f, tween(SHOW_MS, easing = LinearEasing))
        former = stage
    }
    val breath = if (isCalm) null else rememberInfiniteTransition(label = "stars")
        .animateFloat(0f, 1f, infiniteRepeatable(tween((BREATH * 1000).toInt(), easing = LinearEasing)), "breath")

    Canvas(modifier.fillMaxWidth().aspectRatio(WIDTH / HEIGHT)) {
        val seconds = clock.value * SHOW_MS / 1000
        fun grown(wasThere: Boolean, delay: Float, length: Float) =
            if (wasThere) 1f else Tide.transform(((seconds - delay) / length).coerceIn(0f, 1f))
        withTransform({ scale(size.width / WIDTH, size.width / WIDTH, Offset.Zero) }) {
            for (index in 0 until COUNT - 1) {
                if (!isLinked(index, stage, isJoined)) continue
                val wasThere = isLinked(index, former, false)
                val grown = if (isJoined) grown(false, turnOf(index) * 0.18f, 1.4f)
                else grown(wasThere, turnOf(index) * 0.16f + 0.5f, 1.1f)
                val from = stars[index].at
                if (grown > 0) drawLine(
                    palette.accent.copy(alpha = 0.5f), from, from + (stars[index + 1].at - from) * grown, 0.8f, StrokeCap.Round,
                )
            }
            stars.forEachIndexed { index, (at, size) ->
                withTransform({
                    translate(at.x, at.y)
                    scale(size, size, Offset.Zero)
                }) {
                    drawCircle(palette.edge, 1.4f, Offset.Zero)
                    if (!isLit(index, stage)) return@withTransform
                    val grown = grown(isLit(index, former), turnOf(index) * 0.16f, 1.2f)
                    val phase = if (breath == null) 0.0 else breath.value + turnOf(index) * TURN_SHIFT / BREATH
                    val glow = 0.775f + 0.225f * cos(phase * 2 * PI).toFloat()
                    withTransform({
                        rotate(-90 * (1 - grown), Offset.Zero)
                        scale(grown, grown, Offset.Zero)
                    }) { drawPath(star, palette.leaf, grown * glow) }
                }
            }
        }
    }
}
