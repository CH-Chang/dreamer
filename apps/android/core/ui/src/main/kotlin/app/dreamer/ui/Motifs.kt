package app.dreamer.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.dreamer.data.Picture
import app.dreamer.engraving.Tapir
import app.dreamer.engraving.hashOf
import app.dreamer.engraving.seeded
import coil3.compose.AsyncImage
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

private fun traced(path: String) = PathParser().parsePathString(path).toPath()

private object Mark {
    val far by lazy(LazyThreadSafetyMode.NONE) { traced(Tapir.FAR) }
    val near by lazy(LazyThreadSafetyMode.NONE) { traced(Tapir.TAIL + Tapir.BODY + Tapir.EAR) }
    val lines by lazy(LazyThreadSafetyMode.NONE) { traced(Tapir.lines[0] + Tapir.lines[4] + Tapir.EYE) }
}

@Composable
fun BakuMark(modifier: Modifier = Modifier, color: Color = LocalContentColor.current) {
    val ground = LocalPalette.current.ground
    Canvas(modifier.aspectRatio(288f / 216)) {
        withTransform({
            scale(size.width / 288, size.width / 288, Offset.Zero)
            translate(-28f, -14f)
        }) {
            drawPath(Mark.far, color, 0.5f)
            drawPath(Mark.near, color)
            drawPath(Mark.lines, ground, style = engravedLine(6f))
        }
    }
}

private val crowns = listOf("M12 3a2.5 2.5 0 1 0 .1 0", "M5 4q7 9 14 0", "M12 3l4 5h-8Z", "M7 8a5 5 0 0 1 10 0", "M6 8l6 -5l6 5")
private val stems = listOf("M12 8v9", "M12 8q-4 4 0 9", "M12 8v9M7 12h10", "M12 8v9M7 15l5 -4l5 4", "M12 8v9M8 10v4M16 10v4")
private val bases = listOf("M7 20h10", "M5 18q7 5 14 0", "M8 21l4 -4l4 4", "M12 17a2 2 0 1 0 .1 0")
private val sigils = mapOf(
    "平靜" to "M3 14q4.5 -5 9 0t9 0M12 3v5M9 19h6",
    "奇怪" to "M12 12a3 3 0 1 1 3 3a7 7 0 1 1 4 -9M4 21l4 -3",
    "好笑" to "M4 9a8 8 0 0 0 16 0M8 3v3M16 3v3M12 17v4M10 21h4",
    "害怕" to "M4 4l8 9l8 -9M12 13v4M8 21l4 -3l4 3M12 6v1",
    "想念" to "M16 4a7 7 0 1 0 0 12M12 10h9M16 20v1M20 7v6",
    "飛行" to "M12 21V8M12 8C9 3 5 3 3 6M12 8c3 -5 7 -5 9 -2M8 15l4 -4l4 4",
)

private fun sigilOf(seed: String): String {
    sigils[seed]?.let { return it }
    val hash = hashOf(seed).toUInt().toLong()
    fun pick(parts: List<String>, step: Int) = parts[(hash / step % parts.size).toInt()]
    return pick(crowns, 1) + pick(stems, 5) + pick(bases, 25)
}

@Composable
fun Sigil(seed: String, modifier: Modifier = Modifier, size: Dp = 18.dp, color: Color = LocalContentColor.current) {
    val path = remember(seed) { traced(sigilOf(seed)) }
    Canvas(modifier.size(size)) { engraved(path, 24f, 1.1f, color) }
}

private fun omenOf(seed: String) = Path().apply {
    val random = seeded(hashOf(seed))
    val start = random() * 6.28
    fun at(angle: Double, reach: Double) = Offset((cos(angle) * reach).toFloat(), (sin(angle) * reach).toFloat())
    fun ring(radius: Float, center: Offset = Offset.Zero) = addOval(Rect(center, radius))
    fun arc(radius: Float, from: Double, turn: Double) =
        addArc(Rect(Offset.Zero, radius), Math.toDegrees(from).toFloat(), Math.toDegrees(turn).toFloat())
    val knots = List(5) { at(start + it * (2.1 + random() * 0.9), 12 + random() * 18) }
    ring(46f)
    ring(34f)
    knots.forEachIndexed { i, knot -> if (i == 0) moveTo(knot.x, knot.y) else lineTo(knot.x, knot.y) }
    arc(22f, start, 2.2)
    arc(26f, start + 3, 1.4)
    repeat(13) { i ->
        val from = at(i * 0.483 + start, 37.0)
        val to = at(i * 0.483 + start, if (i % 3 == 0) 43.0 else 39.0)
        moveTo(from.x, from.y)
        lineTo(to.x, to.y)
    }
    for (knot in knots) ring(2.4f, knot)
}

@Composable
fun Omen(seed: String, modifier: Modifier = Modifier, width: Float = 0.55f, color: Color = LocalContentColor.current) {
    val path = remember(seed) { omenOf(seed) }
    Canvas(modifier) {
        withTransform({
            scale(size.minDimension / 100, size.minDimension / 100, Offset.Zero)
            translate(50f, 50f)
        }) { drawPath(path, color, style = engravedLine(width)) }
    }
}

@Composable
fun Avatar(source: String, seed: String, size: Dp = 28.dp, modifier: Modifier = Modifier) {
    val palette = LocalPalette.current
    Box(
        modifier = modifier.size(size).clip(CircleShape).background(palette.raised).border(1.dp, palette.line, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        Omen(seed, Modifier.fillMaxSize(0.82f), 1.6f, palette.accent)
        if (source.isNotEmpty()) AsyncImage(Picture(source, isThumbnail = true), null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
    }
}

@Composable
fun Moon(fill: Float, modifier: Modifier = Modifier) {
    val palette = LocalPalette.current
    val shown = animateFloatAsState(fill, tween(900, easing = Tide), label = "moon")
    Canvas(modifier.aspectRatio(1f).graphicsLayer()) {
        withTransform({
            scale(size.width / 36, size.width / 36, Offset.Zero)
            translate(18f, 18f)
        }) {
            drawCircle(palette.moonDark, 17f, Offset.Zero)
            drawCircle(palette.moonRim, 17f, Offset.Zero, style = Stroke(0.7f))
            val light = shown.value
            val bulge = abs(1 - 2 * light) * 17
            val lit = Path().apply {
                arcTo(Rect(Offset.Zero, 17f), -90f, 180f, true)
                arcTo(Rect(-bulge, -17f, bulge, 17f), 90f, if (light < 0.5f) -180f else 180f, false)
                close()
            }
            drawPath(lit, palette.leaf)
        }
    }
}
