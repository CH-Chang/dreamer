package app.dreamer.engraving

import android.graphics.Bitmap
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

private const val DAY_MS = 864e5
private const val J2000_DAYS = 10957.5
private const val NOON = 12
private const val TILT = -14.0
private const val DAYS = 30

private val names = listOf("新月", "眉月", "上弦月", "盈凸月", "滿月", "虧凸月", "下弦月", "殘月")

private val seas = listOf(
    doubleArrayOf(-0.35, -0.38, 0.34, 0.26),
    doubleArrayOf(0.18, -0.42, 0.24, 0.2),
    doubleArrayOf(0.42, -0.12, 0.2, 0.24),
    doubleArrayOf(-0.52, 0.06, 0.24, 0.34),
    doubleArrayOf(-0.2, 0.34, 0.2, 0.16),
    doubleArrayOf(0.68, -0.3, 0.12, 0.16),
    doubleArrayOf(0.36, 0.2, 0.16, 0.12),
)

private val pits = listOf(
    Triple(0.1, 0.66, 0.09),
    Triple(-0.32, 0.0, 0.055),
    Triple(0.44, 0.5, 0.06),
    Triple(-0.6, 0.42, 0.05),
    Triple(0.62, 0.14, 0.05),
    Triple(-0.1, -0.7, 0.06),
)

internal data class Moon(val x: Double, val y: Double, val radius: Double)

private fun sine(degrees: Double) = sin(Math.toRadians(degrees))

fun phaseOf(date: LocalDate): Double {
    val noon = date.atTime(NOON, 0).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli()
    val days = noon / DAY_MS - J2000_DAYS
    val elongation = 297.85 + 12.190749 * days
    val moon = 134.963 + 13.064993 * days
    val sun = 357.529 + 0.9856 * days
    val apart = elongation + 6.289 * sine(moon) - 2.1 * sine(sun) +
        1.274 * sine(2 * elongation - moon) + 0.658 * sine(2 * elongation)
    return (apart / 360).mod(1.0)
}

fun phaseName(phase: Double) = names[(phase * 8).roundToInt() % 8]

fun litPath(phase: Double, radius: Double): String {
    val waist = cos(phase * TAU) * radius
    val isWaxing = phase <= 0.5
    val reach = String.format(Locale.ROOT, "%.2f", abs(waist))
    val outer = if (isWaxing) 1 else 0
    val inner = if ((waist > 0) == isWaxing) 0 else 1
    return "M0 ${-radius}A$radius $radius 0 0 $outer 0 ${radius}A$reach $radius 0 0 $inner 0 ${-radius}Z"
}

internal fun Press.cutMoon(moon: Moon, phase: Double) {
    val (x, y, r) = moon
    val disc = circle(x, y, r)
    fill(disc, ink.ground)
    val lit = placed(litPath(phase, r), x, y, 1.0, TILT)
    fill(lit, ink.leaf, if (ink.isDark) 0.34 else 0.92)
    val face = moonFace(ceil(r).toInt().coerceAtLeast(1), phase, if (ink.isDark) 0.12 else 0.1)
    layer(
        shape = disc,
        isClear = true,
        box = Box(x - r, y - r, x + r, y + r),
        gap = max(1.7, r / 30),
        angle = 0.5,
        cross = if (r > 40) 1.1 else 0.0,
        warp = { u, v ->
            val across = (u - x) / r
            if (abs(across) < 1) sqrt(1 - across * across) * r * 0.2 * (1 - abs(v - y) / r) else 0.0
        },
        colour = ink.line,
    ) {
        val bounds = RectF((x - r).toFloat(), (y - r).toFloat(), (x + r).toFloat(), (y + r).toFloat())
        drawBitmap(face, null, bounds, Paint(Paint.FILTER_BITMAP_FLAG))
    }
    if (r > 40) {
        canvas.save()
        canvas.clipPath(lit)
        for ((px, py, pr) in pits) {
            stroke(circle(x + px * r, y + py * r, pr * r), 0.8, ink.cut, 0.7)
            stroke(circle(x + px * r, y + py * r, pr * r * 0.4), 0.8, ink.cut, 0.5)
        }
        canvas.restore()
    }
    stroke(disc, if (r > 40) 1.2 else 0.8, ink.line, 0.9)
}

private fun moonFace(size: Int, phase: Double, darkest: Double): Bitmap {
    val a = phase * TAU
    val tilt = Math.toRadians(TILT)
    val lx = sin(a) * cos(tilt)
    val ly = sin(a) * sin(tilt)
    val lz = -cos(a)
    val pixels = IntArray(size * size)
    for (j in 0 until size) for (i in 0 until size) {
        val nx = i.toDouble() / size * 2 - 1
        val ny = j.toDouble() / size * 2 - 1
        val d = nx * nx + ny * ny
        if (d >= 1) continue
        val light = clamp((nx * lx + ny * ly + sqrt(1 - d) * lz) * 1.7 + 0.04)
        val rough = (wave(nx * 7, 3.0) + wave(ny * 7, 5.0) - 1) * 0.6
        var face = 1.0
        for ((sx, sy, sw, sh) in seas) {
            val q = ((nx - sx) / sw).pow(2) + ((ny - sy) / sh).pow(2) + rough
            face -= 0.46 * ease(clamp(1.25 - q))
        }
        pixels[j * size + i] = grey(max(sqrt(light) * clamp(face, 0.36), darkest))
    }
    return Bitmap.createBitmap(pixels, size, size, Bitmap.Config.ARGB_8888)
}

internal fun Press.lunarRing(x: Double, y: Double, r: Double, phase: Double) {
    val ring = Path()
    repeat(DAYS) { i ->
        val a = i.toDouble() / DAYS * TAU - TAU / 4
        val long = if (i % 5 == 0) 9 else 4
        ring.moveTo(x + cos(a) * r, y + sin(a) * r)
        ring.lineTo(x + cos(a) * (r + long), y + sin(a) * (r + long))
    }
    stroke(circle(x, y, r), 0.8, ink.line, 0.6)
    stroke(ring, 0.8, ink.line, 0.75)
    val a = ((phase * DAYS).roundToInt() % DAYS).toDouble() / DAYS * TAU - TAU / 4
    val star = starShape(x + cos(a) * r, y + sin(a) * r, 8.0)
    fill(circle(x + cos(a) * r, y + sin(a) * r, 6.0), ink.ground)
    fill(star)
    if (!ink.isDark) stroke(star, 0.7)
}
