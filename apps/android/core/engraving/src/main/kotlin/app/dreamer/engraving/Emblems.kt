package app.dreamer.engraving

import android.graphics.Matrix
import android.graphics.Path
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

private val keyParts = listOf(
    "M-7 92L7 92L6 280C6 288 -6 288 -6 280Z",
    "M5 232L40 232L40 243L30 243L30 252L42 252L42 268L28 268L28 260L18 260L18 270L5 270Z",
    "M-12 92C-12 86 12 86 12 92L12 98C12 104 -12 104 -12 98ZM-10 112C-10 108 10 108 10 112L10 116C10 120 -10 120 -10 116ZM-10 218C-10 214 10 214 10 218L10 222C10 226 -10 226 -10 222Z",
    "M22 6C-14 -4 -46 20 -46 52C-46 84 -14 100 22 88C-4 82 -18 68 -18 48C-18 28 -4 12 22 6Z",
)
private const val KEY_STAR = "M30 47C22 45 20 43 18 35C16 43 14 45 6 47C14 49 16 51 18 59C20 51 22 49 30 47Z"

internal fun Press.cutKey(isLit: Boolean): Living {
    val isLow = h < 420
    val size = if (isLow) h * 0.92 else min(h * 0.66, w * 1.1)
    val x = w / 2
    val y = h * if (isLow) 0.47 else 0.45
    val ring = if (isLow) h * 0.37 else min(size * 0.46, w * 0.4)
    layer(gap = 5.5, warp = { u, v -> sin(u * 0.012 + v * 0.01) * 3 }) {
        if (ink.isDark) ramp(0.0, h, 0.08, 0.14, 0.06) else ramp(0.0, h, 0.42, 0.5, 0.42)
        repeat(48) { i ->
            val a = i / 48.0 * TAU
            val ray = Path()
            ray.moveTo(x, y)
            ray.lineTo(x + cos(a - 0.05) * h, y + sin(a - 0.05) * h)
            ray.lineTo(x + cos(a + 0.05) * h, y + sin(a + 0.05) * h)
            ray.close()
            drawPath(ray, toned(1.0, (if (i % 2 == 1) 0.2 else 0.06) * if (isLit) 1.6 else 0.7))
        }
        spot(x, y, ring * 1.7, ring * 1.7, if (isLit) 0.95 else 0.5, 0.75)
    }
    val face = circle(x, y, ring)
    layer(shape = face, gap = 4.4, angle = 0.7, box = Box(x - ring, y - ring, x + ring, y + ring)) {
        if (ink.isDark) ramp(y - ring, y + ring, 0.05, 0.04) else ramp(y - ring, y + ring, 0.8, 0.66)
        spot(x, y, ring, ring, if (!ink.isDark) 0.95 else if (isLit) 0.4 else 0.16, 0.8)
    }
    cutDial(face, x, y, ring)

    val k = ring * 2.5 / 300
    val place = Matrix().apply {
        setTranslate(x.toFloat(), y.toFloat())
        preRotate(24f)
        preScale(k.toFloat(), k.toFloat())
        preTranslate(0f, -150f)
    }
    fun of(d: String) = drawn(d).apply { transform(place) }
    val box = Box(x - ring * 1.3, y - ring * 1.4, x + ring * 1.3, y + ring * 1.4)
    for (d in keyParts) {
        layer(shape = of(d), gap = max(1.8, 2.6 * k), angle = 1.99, edge = 1.4, colour = ink.line, box = box) {
            ramp(y - ring, y + ring, 0.95, 0.6)
            concat(place)
            drawRect(1f, 60f, 61f, 320f, toned(0.1, 0.75))
            spot(-40.0, 70.0, 24.0, 50.0, 0.15, 0.9)
        }
    }
    fill(of(KEY_STAR))
    stroke(of(KEY_STAR), 1.0, ink.line)
    val stars = listOf(
        Point(x - ring * 0.55, y + ring * 0.4), Point(x + ring * 0.6, y - ring * 0.2), Point(x - ring * 0.4, y - ring * 0.56),
    )
    return Living(stars = stars)
}

private fun Press.cutDial(face: Path, x: Double, y: Double, ring: Double) {
    val ticks = Path()
    repeat(120) { i ->
        val a = i / 120.0 * TAU
        val deep = if (i % 10 == 0) 0.9 else if (i % 5 == 0) 0.94 else 0.965
        ticks.moveTo(x + cos(a) * ring * 0.995, y + sin(a) * ring * 0.995)
        ticks.lineTo(x + cos(a) * ring * deep, y + sin(a) * ring * deep)
    }
    stroke(face, 1.4, ink.line)
    stroke(circle(x, y, ring * 0.89), 0.8, ink.line)
    stroke(ticks, 0.8, ink.line, 0.8)
    repeat(12) { i ->
        val a = i / 12.0 * TAU + TAU / 24
        val px = x + cos(a) * ring * 0.79
        val py = y + sin(a) * ring * 0.79
        val r = ring * 0.052
        fill(circle(px, py, r), ink.ground)
        fill(placed(litPath((i + 0.5) / 12, r), px, py))
        stroke(circle(px, py, r), 0.8, ink.line)
    }
    stroke(circle(x, y, ring * 0.69), 0.8, ink.line, 0.7)
}

internal const val BLANK_WIDTH = 160.0
internal const val BLANK_HEIGHT = 132.0

internal fun blankFade(x: Double, y: Double) = clamp(1.5 - hypot((x - 80) / 74, (y - 70) / 60) * 1.4)

internal fun Press.cutBlank() {
    layer(gap = 3.6, warp = { u, _ -> sin(u * 0.04) * 2 }) {
        ramp(0.0, 132.0, 0.1, 0.2, 0.1)
        spot(80.0, 40.0, 50.0, 46.0, 0.55, 0.7)
    }
    cutHill({ 108.0 }, 0.4, 0.1, gap = 3.0, edge = 0.0)
    val (x, y) = candle(80.0, 112.0, 44.0, false)
    val smoke = Path().apply {
        moveTo(x, y)
        cubicTo(x - 12, y - 14, x + 14, y - 22, x + 2, y - 38)
        cubicTo(x - 5, y - 48, x + 5, y - 54, x + 3, y - 62)
    }
    stroke(smoke, 3.0, ink.ground)
    stroke(smoke, 1.0, ink.line)
}
