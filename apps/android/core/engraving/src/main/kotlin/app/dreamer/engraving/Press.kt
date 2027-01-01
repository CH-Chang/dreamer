package app.dreamer.engraving

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import androidx.core.graphics.createBitmap
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

data class Ink(
    val isDark: Boolean,
    val ground: Int,
    val etch: Int,
    val leaf: Int,
) {
    val line get() = if (isDark) leaf else etch
    val cut get() = if (isDark) ground else etch
}

internal data class Row(val across: Double, val width: Double)

private const val EDGE = 3
private const val CROSS_FROM = 0.42
private const val LINE = 0.43
private const val THINNEST = 0.07

internal class Press(
    val w: Double,
    val h: Double,
    val ink: Ink,
    scale: Double,
    private val checkpoint: () -> Unit = {},
    private val fade: (Double, Double) -> Double = { _, _ -> 1.0 },
) {
    val print: Bitmap = createBitmap((w * scale).roundToInt().coerceAtLeast(1), (h * scale).roundToInt().coerceAtLeast(1))
    val canvas = Canvas(print).apply { scale(scale.toFloat(), scale.toFloat()) }

    private val bufferWidth = ceil(w / 2).toInt().coerceAtLeast(1)
    private val bufferHeight = ceil(h / 2).toInt().coerceAtLeast(1)
    private val buffer = createBitmap(bufferWidth, bufferHeight)
    private val pixels = IntArray(bufferWidth * bufferHeight)
    private val step = if (w < 200) 1.25 else 2.5
    private val pen = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }

    fun layer(
        shape: Path? = null,
        gap: Double = 5.0,
        rows: List<Row>? = null,
        angle: Double = 0.0,
        cross: Double = 0.0,
        box: Box = Box(0.0, 0.0, w, h),
        warp: (Double, Double) -> Double = { _, _ -> 0.0 },
        edge: Double = 0.0,
        colour: Int = ink.etch,
        isClear: Boolean = false,
        weight: Double = 1.0,
        paint: Canvas.() -> Unit,
    ) {
        checkpoint()
        if (shape != null && !isClear) fill(shape, ink.ground)
        buffer.eraseColor(Color.TRANSPARENT)
        Canvas(buffer).apply {
            scale(0.5f, 0.5f)
            if (shape != null) clipPath(shape)
            paint()
        }
        buffer.getPixels(pixels, 0, bufferWidth, 0, 0, bufferWidth, bufferHeight)
        cut(box, rows, gap, angle, 0.0, warp, colour, weight)
        if (cross != 0.0) cut(box, rows, gap, angle + cross, CROSS_FROM, warp, colour, weight)
        if (edge > 0 && shape != null) stroke(shape, edge, colour)
    }

    fun stroke(path: Path, width: Double = 1.0, colour: Int = ink.etch, alpha: Double = 1.0) {
        pen.style = Paint.Style.STROKE
        pen.strokeWidth = width.toFloat()
        draw(path, colour, alpha)
    }

    fun fill(path: Path, colour: Int = ink.leaf, alpha: Double = 1.0) {
        pen.style = Paint.Style.FILL
        draw(path, colour, alpha)
    }

    private fun draw(path: Path, colour: Int, alpha: Double) {
        pen.color = colour
        pen.alpha = (alpha.coerceIn(0.0, 1.0) * 255).roundToInt()
        canvas.drawPath(path, pen)
    }

    private fun inkAt(x: Double, y: Double, weight: Double): Double {
        if (x < -EDGE || y < -EDGE || x > w + EDGE || y >= h) return 0.0
        val row = (y.toInt() shr 1).coerceIn(0, bufferHeight - 1)
        val column = (x.toInt() shr 1).coerceIn(0, bufferWidth - 1)
        val pixel = pixels[row * bufferWidth + column]
        val tone = Color.red(pixel) / 255.0
        return (if (ink.isDark) tone else (1 - tone) * 0.74) * (Color.alpha(pixel) / 255.0) * weight
    }

    private fun cut(
        box: Box,
        rows: List<Row>?,
        gap: Double,
        turn: Double,
        floor: Double,
        warp: (Double, Double) -> Double,
        colour: Int,
        weight: Double,
    ) {
        val (left, top, right, bottom) = box
        val centerX = (left + right) / 2
        val centerY = (top + bottom) / 2
        val cos = cos(turn)
        val sin = sin(turn)
        val reach = (abs(cos) * (right - left) + abs(sin) * (bottom - top)) / 2
        val depth = (abs(sin) * (right - left) + abs(cos) * (bottom - top)) / 2
        val lines = rows ?: List(ceil(depth * 2 / gap).toInt() + 1) { Row(it * gap - depth, gap) }
        val most = (ceil((reach * 2 + step) / step).toInt() + 2) * 2
        val upper = FloatArray(most)
        val lower = FloatArray(most)

        lines.forEachIndexed { k, (across, wide) ->
            checkpoint()
            val path = Path()
            var count = 0
            fun close() {
                if (count > 2) {
                    path.moveTo(upper[0], upper[1])
                    for (i in 2 until count step 2) path.lineTo(upper[i], upper[i + 1])
                    for (i in count - 2 downTo 0 step 2) path.lineTo(lower[i], lower[i + 1])
                    path.close()
                }
                count = 0
            }
            var u = -reach
            while (u < reach + step) {
                val v = across + warp(u + centerX, across + centerY) + sin(u * 0.045 + k * 2.4) * wide * 0.07
                val x = centerX + u * cos - v * sin
                val y = centerY + u * sin + v * cos
                val shown = inkAt(x, y, weight) - floor
                val half = if (shown <= 0) 0.0 else {
                    shown * wide * LINE * fade(x, y) * (0.92 + wave(u / 34 + k * 7.31, (k % 19).toDouble()) * 0.16)
                }
                if (half < THINNEST) close() else {
                    upper[count] = (x + sin * half).toFloat()
                    lower[count] = (x - sin * half).toFloat()
                    upper[count + 1] = (y - cos * half).toFloat()
                    lower[count + 1] = (y + cos * half).toFloat()
                    count += 2
                }
                u += step
            }
            close()
            fill(path, colour)
        }
    }
}
