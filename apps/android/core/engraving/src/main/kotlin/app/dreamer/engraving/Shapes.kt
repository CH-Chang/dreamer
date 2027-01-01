package app.dreamer.engraving

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import androidx.core.graphics.PathParser
import kotlin.math.cos
import kotlin.math.sin

internal data class Point(val x: Double, val y: Double)

internal data class Box(val left: Double, val top: Double, val right: Double, val bottom: Double)

internal fun Path.moveTo(x: Double, y: Double) = moveTo(x.toFloat(), y.toFloat())

internal fun Path.lineTo(x: Double, y: Double) = lineTo(x.toFloat(), y.toFloat())

internal fun Path.quadTo(x1: Double, y1: Double, x2: Double, y2: Double) =
    quadTo(x1.toFloat(), y1.toFloat(), x2.toFloat(), y2.toFloat())

internal fun Path.cubicTo(x1: Double, y1: Double, x2: Double, y2: Double, x3: Double, y3: Double) =
    cubicTo(x1.toFloat(), y1.toFloat(), x2.toFloat(), y2.toFloat(), x3.toFloat(), y3.toFloat())

internal fun Path.dome(x: Double, y: Double, r: Double) =
    arcTo(RectF((x - r).toFloat(), (y - r).toFloat(), (x + r).toFloat(), (y + r).toFloat()), 180f, 180f, false)

internal fun rectangle(left: Double, top: Double, width: Double, height: Double) = Path().apply {
    addRect(left.toFloat(), top.toFloat(), (left + width).toFloat(), (top + height).toFloat(), Path.Direction.CW)
}

internal fun roundRectangle(left: Double, top: Double, width: Double, height: Double, high: Double, low: Double = high) =
    Path().apply {
        val (a, b) = high.toFloat() to low.toFloat()
        val bounds = RectF(left.toFloat(), top.toFloat(), (left + width).toFloat(), (top + height).toFloat())
        addRoundRect(bounds, floatArrayOf(a, a, a, a, b, b, b, b), Path.Direction.CW)
    }

internal fun circle(x: Double, y: Double, r: Double) =
    Path().apply { addCircle(x.toFloat(), y.toFloat(), r.toFloat(), Path.Direction.CW) }

internal fun starShape(x: Double, y: Double, r: Double) = Path().apply {
    repeat(8) { i ->
        val a = i * TAU / 8 - TAU / 4
        val d = if (i % 2 == 1) r * 0.2 else r
        if (i == 0) moveTo(x + cos(a) * d, y + sin(a) * d) else lineTo(x + cos(a) * d, y + sin(a) * d)
    }
    close()
}

internal fun drawn(d: String): Path = PathParser.createPathFromPathData(d)

internal fun placed(d: String, x: Double, y: Double, scale: Double = 1.0, turn: Double = 0.0): Path {
    val matrix = Matrix().apply {
        setScale(scale.toFloat(), scale.toFloat())
        postRotate(turn.toFloat())
        postTranslate(x.toFloat(), y.toFloat())
    }
    return drawn(d).apply { transform(matrix) }
}

internal fun leafAt(x: Double, y: Double, size: Double, turn: Double) =
    placed("M0 0C.3 -.32 .75 -.3 1 0C.75 .3 .3 .32 0 0Z", x, y, size, turn)

internal fun grey(tone: Double, alpha: Double = 1.0): Int {
    val level = (tone.coerceIn(0.0, 1.0) * 255).toInt()
    return Color.argb((alpha.coerceIn(0.0, 1.0) * 255).toInt(), level, level, level)
}

internal fun toned(tone: Double, alpha: Double = 1.0) = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = grey(tone, alpha) }

internal fun Canvas.ramp(from: Double, to: Double, vararg tones: Double) {
    val colors = IntArray(tones.size) { grey(tones[it]) }
    val shader = LinearGradient(0f, from.toFloat(), 0f, to.toFloat(), colors, null, Shader.TileMode.CLAMP)
    drawPaint(Paint().apply { this.shader = shader })
}

internal fun Canvas.spot(
    x: Double,
    y: Double,
    rx: Double,
    ry: Double,
    tone: Double,
    alpha: Double = 1.0,
    core: Double = 0.0,
    erases: Boolean = false,
) {
    if (rx <= 0 || ry <= 0) return
    val colors = intArrayOf(grey(tone, alpha), grey(tone, alpha * 0.42), grey(tone, 0.0))
    val stops = floatArrayOf(core.toFloat(), ((1 + core) / 2).toFloat(), 1f)
    val paint = Paint().apply {
        shader = RadialGradient(0f, 0f, 1f, colors, stops, Shader.TileMode.CLAMP)
        if (erases) xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_OUT)
    }
    save()
    translate(x.toFloat(), y.toFloat())
    scale(rx.toFloat(), ry.toFloat())
    drawRect(-1f, -1f, 1f, 1f, paint)
    restore()
}
