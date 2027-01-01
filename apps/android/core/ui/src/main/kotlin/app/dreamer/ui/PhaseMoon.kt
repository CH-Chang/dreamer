package app.dreamer.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.dreamer.engraving.litPath

private const val FULL_MOON_LENGTH = 72.0
private const val RADIUS = 9.0
private const val MOST_SPARKS = 3

fun fullness(text: String): Double {
    val length = text.trim().length
    return if (length == 0) 0.0 else (length / FULL_MOON_LENGTH).coerceIn(0.08, 1.0)
}

fun writtenPhase(fill: Double) = when {
    fill == 0.0 -> "新月，墨還是空的"
    fill < 0.4 -> "一彎眉月"
    fill < 0.65 -> "半個月亮"
    fill < 1 -> "快要圓了"
    else -> "滿月"
}

@Composable
fun PhaseMoon(phase: Double, modifier: Modifier = Modifier, size: Dp = 24.dp, sparks: Int = 0) {
    val palette = LocalPalette.current
    val lit = remember(phase) { if (phase > 0) PathParser().parsePathString(litPath(phase, RADIUS)).toPath() else null }
    Canvas(modifier.size(size)) {
        withTransform({
            scale(this@Canvas.size.width / 24, this@Canvas.size.width / 24, Offset.Zero)
            translate(12f, 12f)
        }) {
            if (lit != null) rotate(-14f, Offset.Zero) { drawPath(lit, palette.leaf) }
            drawCircle(palette.edge, RADIUS.toFloat(), Offset.Zero, style = Stroke(1f))
            repeat(sparks.coerceAtMost(MOST_SPARKS)) { drawCircle(palette.accent, 1.6f, Offset(13.5f - it * 1.5f, it * 5f - 5)) }
        }
    }
}

@Composable
fun TextPhase(text: String) {
    val fill = fullness(text)
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        PhaseMoon(fill / 2)
        Dim(writtenPhase(fill))
    }
}
