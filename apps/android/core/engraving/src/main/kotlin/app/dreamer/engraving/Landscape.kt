package app.dreamer.engraving

import android.graphics.Path
import java.time.LocalDate
import java.time.LocalDateTime
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.ln
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

internal class Landscape(val living: Living, val mound: Ridge)

internal data class Place(val left: Double, val top: Double, val size: Double)

private fun seasonOf(date: LocalDate) = (date.monthValue + 9) % 12 / 3

private fun seedOf(date: LocalDate) = date.year * 372 + (date.monthValue - 1) * 31 + date.dayOfMonth

internal fun Press.cutLandscape(date: LocalDate, now: LocalDateTime, isTall: Boolean, cover: CoverKind?): Landscape {
    val hour = now.hour + now.minute / 60.0
    val seed = seedOf(date)
    val season = seasonOf(date)
    val phase = phaseOf(date)
    val random = seeded(seed)
    val radius = min(w * 0.21, h * 0.2)
    val floor = h * if (isTall) 0.66 else 0.68
    val turn = (hour - 12 - 24 * phase) / 24 * TAU
    val moon = Moon(
        w * (if (isTall) 0.6 else 0.68) + sin(turn) * w * 0.05,
        h * (if (isTall) 0.31 else 0.36) - cos(turn) * h * 0.03,
        radius,
    )
    val night = cutSky(hour, seed, moon, floor, hasHalo = phase > 0.46 && phase < 0.54)
    val stars = mutableListOf<Point>()
    if (night > 0.05) {
        repeat((w * h / 5200).toInt() + 1) {
            val x = random() * w
            val y = random() * floor * 0.95
            val r = 1 + random().pow(4) * 4.5
            if (hypot(x - moon.x, y - moon.y) < radius * 1.55) return@repeat
            val star = if (r > 1.7) starShape(x, y, r * 1.7) else circle(x, y, r * 0.7)
            stroke(star, 2.6, ink.ground, night)
            fill(star, ink.leaf, night)
            if (r > 2.2) stars += Point(x, y)
        }
        stars += starChart(
            season, w * if (isTall) 0.1 else 0.07, h * if (isTall) 0.3 else 0.2, min(w * 0.27, h * 0.34), night,
        )
    }
    cutMoon(moon, phase)
    lunarRing(moon.x, moon.y, radius * 1.3, phase)

    val lift = (1 - night) * if (ink.isDark) 0.08 else 0.3
    val light = moon.x / w
    cutHill(
        ridgeOf(seed + 3, floor + h * 0.03, h * 0.17, w * 0.26),
        0.42 + lift, 0.26 + lift, 0.2 + lift,
        gap = 4.0, light = light, edge = 0.9,
    )
    val living = cutCountry(cover, seed, floor, moon.x, light, lift, random)

    val mound: Ridge = {
        h * (if (isTall) 0.86 else 0.87) + (it / w - 0.3).pow(2) * h * 0.3 - wave(it / 60, seed.toDouble()) * 5
    }
    cutHill(mound, 0.42 + lift, 0.12 + lift, 0.05 + lift, gap = 5.0, light = 0.45, cross = 1.0)
    val grass = Path()
    repeat((w / 9).toInt() + 1) {
        val x = random() * w
        val y = mound(x) + 3 + random() * h * 0.05
        for (lean in listOf(-4, 0, 5)) {
            grass.moveTo(x, y)
            grass.quadTo(x + lean * 0.3, y - 6, x + lean, y - 8 - random() * 6)
        }
    }
    stroke(grass, 0.8)

    val tall = clamp(h * 0.12, 34.0, 92.0)
    val stand = w * if (isTall) 0.72 else 0.8
    val isLit = night > 0.3
    val wick = candle(stand, mound(stand) + tall * 0.14, tall, isLit)
    if (isTall) candle(stand + tall * 0.42, mound(stand) + tall * 0.2, tall * 0.62, false)
    branch(
        season, seed, -8.0, if (isTall) h * 0.05 else 10.0,
        if (isTall) min(w * 0.36, h * 0.42) else min(w * 0.3, h * 0.26),
    )
    return Landscape(living.copy(moon = moon, stars = stars, wick = wick.takeIf { isLit }), mound)
}

private fun Press.cutCountry(
    cover: CoverKind?,
    seed: Int,
    floor: Double,
    moonX: Double,
    light: Double,
    lift: Double,
    random: () -> Double,
): Living {
    if (cover == CoverKind.Sea) {
        val line = floor + h * 0.045
        cutSea(line, moonX, 0.08 + lift * 0.8)
        return Living(ripples = Box(w * 0.56, line + h * 0.03, w, line + h * 0.1))
    }
    if (cover == CoverKind.Flight) {
        cloudBank(floor + h * 0.06, w * 0.13, seed, 0.6 + lift * 0.6, moonX)
        cloudBank(floor + h * 0.16, w * 0.19, seed + 5, 0.85, moonX)
        return Living(feathers = Box(w * 0.05, 0.0, w, h * 0.8))
    }
    val middle = ridgeOf(seed + 9, floor + h * 0.09, h * 0.13, w * 0.34)
    cutHill(middle, 0.4 + lift, 0.16 + lift, 0.06 + lift, gap = 4.6, light = light)
    if (cover == null) return Living()
    if (cover != CoverKind.Forest) return Living(sparks = Box(w * 0.1, 0.0, w, floor))
    repeat(2) { row ->
        repeat(12) { i ->
            val x = w * (0.32 + (i + random() * 0.8) / 12 * 0.74)
            val tall = h * (0.1 + row * 0.06 + random() * 0.07)
            pine(x, middle(x) + h * (0.02 + row * 0.05), tall, random, 0.6 + row * 0.4)
        }
    }
    return Living(leaves = Box(0.0, 0.0, w, h * 0.9))
}

internal fun beastPlace(mound: Ridge, w: Double, h: Double, isTall: Boolean, dreams: Int): Place {
    val grown = clamp(ln(dreams + 1.0) / ln(366.0))
    val size = min(w * if (isTall) 0.62 else 0.5, h * 0.62) * mix(0.42, 1.0, grown)
    val left = w * if (isTall) 0.09 else 0.05
    return Place(left, mound(left + size * 0.45) - size * 0.705, size)
}
