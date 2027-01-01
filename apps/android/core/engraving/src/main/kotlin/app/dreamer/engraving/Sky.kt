package app.dreamer.engraving

import android.graphics.Paint
import android.graphics.Path
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sign
import kotlin.math.sin

private class Chart(val stars: List<Triple<Double, Double, Int>>, val lines: List<List<Int>>)

private val charts = listOf(
    Chart(
        listOf(
            Triple(0.72, 0.8, 3), Triple(0.7, 0.6, 2), Triple(0.62, 0.46, 3), Triple(0.66, 0.3, 2), Triple(0.82, 0.18, 2),
            Triple(0.9, 0.27, 2), Triple(0.2, 0.42, 2), Triple(0.22, 0.64, 2), Triple(0.0, 0.62, 3),
        ),
        listOf(listOf(0, 1, 2, 3, 4, 5), listOf(2, 6, 8, 7, 0)),
    ),
    Chart(
        listOf(
            Triple(0.9, 0.05, 2), Triple(0.95, 0.2, 2), Triple(0.93, 0.36, 2), Triple(0.78, 0.26, 2), Triple(0.7, 0.32, 4),
            Triple(0.64, 0.42, 2), Triple(0.52, 0.62, 2), Triple(0.5, 0.75, 2), Triple(0.48, 0.88, 2), Triple(0.36, 0.95, 2),
            Triple(0.2, 0.93, 2), Triple(0.1, 0.82, 2), Triple(0.13, 0.75, 2), Triple(0.2, 0.68, 3),
        ),
        listOf(listOf(0, 3), listOf(1, 3), listOf(2, 3), (3..13).toList()),
    ),
    Chart(
        listOf(
            Triple(0.08, 0.2, 3), Triple(0.55, 0.22, 3), Triple(0.58, 0.68, 3), Triple(0.1, 0.65, 2), Triple(0.74, 0.78, 2),
            Triple(0.8, 0.82, 2), Triple(1.0, 0.62, 3), Triple(0.78, 0.1, 2), Triple(0.92, 0.02, 2),
        ),
        listOf(listOf(0, 1, 2, 3, 0), listOf(2, 4, 5, 6), listOf(1, 7, 8)),
    ),
    Chart(
        listOf(
            Triple(0.25, 0.14, 4), Triple(0.68, 0.2, 3), Triple(0.56, 0.5, 2), Triple(0.49, 0.53, 2), Triple(0.42, 0.56, 2),
            Triple(0.32, 0.92, 2), Triple(0.76, 0.86, 4), Triple(0.47, 0.0, 2),
        ),
        listOf(listOf(7, 0, 4, 3, 2, 1, 7), listOf(4, 5), listOf(2, 6), listOf(0, 1), listOf(5, 6)),
    ),
)

internal fun Press.starChart(season: Int, x: Double, y: Double, size: Double, seen: Double): List<Point> {
    val chart = charts[season]
    val points = chart.stars.map { Point(x + it.first * size, y + it.second * size) }
    val path = Path()
    for (line in chart.lines) line.forEachIndexed { k, i ->
        val (px, py) = points[i]
        if (k == 0) path.moveTo(px, py) else path.lineTo(px, py)
    }
    stroke(path, 2.4, ink.ground, seen * 0.8)
    stroke(path, 0.8, ink.leaf, seen * 0.8)
    points.zip(chart.stars) { (px, py), star ->
        val shape = starShape(px, py, star.third * 2.1)
        stroke(shape, 3.0, ink.ground, seen)
        fill(shape, ink.leaf, seen)
    }
    return points
}

private class Hour(val at: Double, val top: Double, val low: Double)

private val hours = listOf(
    Hour(0.0, 0.05, 0.17), Hour(4.5, 0.06, 0.24), Hour(6.3, 0.24, 0.82), Hour(9.0, 0.5, 0.8),
    Hour(15.5, 0.52, 0.78), Hour(17.6, 0.2, 0.8), Hour(19.3, 0.07, 0.26), Hour(24.0, 0.05, 0.17),
)

private class Cloud(val x: Double, val y: Double, val rx: Double, val ry: Double, val light: Double)

internal fun Press.cutSky(
    hour: Double,
    seed: Int,
    moon: Moon,
    floor: Double,
    hasHalo: Boolean = false,
    gap: Double = 5.5,
): Double {
    val (a, b) = hours.zipWithNext().first { hour <= it.second.at }
    val t = ease((hour - a.at) / (b.at - a.at))
    val top = mix(a.top, b.top, t)
    val low = mix(a.low, b.low, t)
    val night = clamp(if (hour < 12) (6.6 - hour) / 1.6 else (hour - 17.2) / 1.6)
    val random = seeded(seed)
    val clouds = List(5) {
        Cloud(random() * w, floor * (0.2 + random() * 0.72), w * (0.2 + random() * 0.3), 6 + random() * 12, random())
    }
    val isRising = hour < 12
    val isNear = abs(hour - if (isRising) 6.3 else 17.6) < 1.7
    val sun = Point(w * if (isRising) 0.14 else 0.7, floor - h * 0.08)
    val isLarge = h > 500
    val high = if (1 - night <= 0.6 || gap <= 4 || isNear) null else Moon(
        w * mix(if (isLarge) 0.13 else 0.2, if (isLarge) 0.24 else 0.36, clamp((hour - 7) / 9)),
        floor * (0.6 - sin(clamp((hour - 6) / 12) * Math.PI) * 0.12),
        min(w, h) * 0.035,
    )
    layer(
        gap = gap,
        weight = if (ink.isDark) mix(0.5, 1.0, night) else mix(1.0, 0.78, night),
        warp = { u, v -> sin(u * 0.012 + v * 0.01) * 3 },
    ) {
        ramp(0.0, floor, top, mix(top, low, 0.3), low)
        if (isNear) {
            repeat(40) { i ->
                val turn = i / 40.0 * TAU
                val ray = Path()
                ray.moveTo(sun.x, sun.y)
                ray.lineTo(sun.x + cos(turn - 0.045) * h * 2, sun.y + sin(turn - 0.05) * h * 2)
                ray.lineTo(sun.x + cos(turn + 0.05) * h * 2, sun.y + sin(turn + 0.05) * h * 2)
                ray.close()
                drawPath(ray, if (i % 2 == 1) toned(1.0, 0.34) else toned(0.0, 0.16))
            }
            spot(sun.x, sun.y, w * 0.6, h * 0.34, 1.0, 0.8)
        }
        for (cloud in clouds) {
            spot(cloud.x, cloud.y + cloud.ry * 0.5, cloud.rx, cloud.ry, if (night > 0.5) 0.02 else 0.3, 0.5)
            spot(cloud.x, cloud.y, cloud.rx, cloud.ry * 0.7, if (night > 0.5) 0.42 else 1.0, 0.4 + cloud.light * 0.4)
        }
        val (x, y, r) = moon
        spot(x, y, r * 2.6, r * 2.6, if (night > 0.5) 0.5 else 0.95, 0.75, 0.3)
        if (high != null) spot(high.x, high.y, high.radius * 4.4, high.radius * 4.4, 1.0, 1.0, 0.5, erases = true)
        if (hasHalo) {
            val ring = toned(0.85, 0.8).apply {
                style = Paint.Style.STROKE
                strokeWidth = (r * 0.12).toFloat()
            }
            drawPath(circle(x, y, r * 1.72), ring)
        }
    }
    if (isNear && gap > 4) {
        val r = min(w, h) * 0.06
        fill(circle(sun.x, sun.y, r * 1.18), ink.ground)
        fill(circle(sun.x, sun.y, r))
        stroke(circle(sun.x, sun.y, r * 1.18), 1.0, ink.line)
    }
    if (high != null) cutSun(high, floor, random, isLarge)
    return night
}

private fun Press.cutSun(sun: Moon, floor: Double, random: () -> Double, isLarge: Boolean) {
    val (x, y, r) = sun
    val rays = Path()
    repeat(32) { i ->
        val a = i / 32.0 * TAU
        val reach = r * if (i % 2 == 1) 1.9 else 2.7
        rays.moveTo(x + cos(a) * r * 1.35, y + sin(a) * r * 1.35)
        rays.lineTo(x + cos(a) * reach, y + sin(a) * reach)
    }
    stroke(rays, 1.0, ink.line)
    fill(circle(x, y, r))
    stroke(circle(x, y, r), 1.0, ink.cut)
    stroke(circle(x, y, r * 1.2), 0.8, ink.line)
    val places = if (isLarge) listOf(Triple(0.26, 0.8, 0.28), Triple(0.8, 0.88, 0.22)) else listOf(Triple(0.22, 0.86, 0.28))
    for ((cx, cy, wide) in places) cutCumulus(w * cx + (random() - 0.5) * w * 0.1, floor * cy, w * wide, x)
}

private fun Press.cutCumulus(x: Double, y: Double, wide: Double, light: Double) {
    val puffs = listOf(-0.36 to 0.1, -0.17 to 0.17, 0.06 to 0.22, 0.27 to 0.15, 0.42 to 0.08)
        .map { (at, r) -> Moon(x + at * wide, y - r * wide * 0.5, r * wide) }
    val shape = puffShape(puffs, y)
    stroke(shape, 2.2)
    layer(
        shape = shape,
        gap = 3.4,
        box = Box(x - wide, y - wide * 0.5, x + wide, y),
        warp = { u, _ -> sin((u - x) / wide * 9).pow(2) * -5 },
    ) {
        ramp(y - wide * 0.3, y, 0.95, 0.35)
        for ((px, py, r) in puffs) spot(px + sign(light - px) * r * 0.3, py - r * 0.3, r, r, 1.0, 0.8)
    }
}

internal fun puffShape(puffs: List<Moon>, foot: Double) = Path().apply {
    for ((x, y, r) in puffs) {
        moveTo(x - r, foot)
        dome(x, y, r)
        lineTo(x + r, foot)
        close()
    }
}
