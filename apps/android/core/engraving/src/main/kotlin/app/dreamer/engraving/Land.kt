package app.dreamer.engraving

import android.graphics.Path
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sign
import kotlin.math.sin

internal typealias Ridge = (Double) -> Double

internal fun ridgeOf(seed: Int, base: Double, height: Double, scale: Double): Ridge =
    { x -> base - (wave(x / scale, seed.toDouble()) * 0.7 + wave(x / scale * 2.7, seed + 1.0) * 0.3) * height }

private fun Press.under(ridge: Ridge) = Path().apply {
    moveTo(-9.0, h + 9)
    var x = -9.0
    while (x <= w + 9) {
        lineTo(x, ridge(x))
        x += 4
    }
    lineTo(w + 9, h + 9)
    close()
}

internal fun Press.cutHill(
    ridge: Ridge,
    vararg tones: Double,
    gap: Double = 5.0,
    light: Double = 0.6,
    cross: Double = 0.0,
    edge: Double = 1.0,
) {
    val top = (0 until 40).minOf { ridge(it / 39.0 * w) }
    layer(
        shape = under(ridge),
        gap = gap,
        cross = cross,
        edge = edge,
        rows = List(ceil((h - top + 60) / gap).toInt().coerceAtLeast(0)) { Row(it * gap + 2, gap) },
        box = Box(0.0, 0.0, w, 0.001),
        warp = { x, _ -> ridge(x) },
    ) {
        ramp(top, top + (h - top) * 0.8, *tones)
        spot(w * light, top, w * 0.45, (h - top) * 0.45, 0.8, 0.5)
    }
}

internal fun Press.pine(x: Double, y: Double, tall: Double, random: () -> Double, alpha: Double = 1.0) {
    val wide = tall * 0.2
    val body = Path()
    val boughs = Path()
    body.moveTo(x, y - tall)
    val tiers = max(5, (tall / 9).roundToInt())
    val right = mutableListOf<Point>()
    for (i in 1..tiers) {
        val t = i.toDouble() / tiers
        val reach = wide * t.pow(0.8) * (0.8 + random() * 0.4)
        val level = y - tall + tall * 0.94 * t
        body.lineTo(x - reach, level)
        body.lineTo(x - reach * 0.55, level - 1)
        right += Point(x + reach * 0.55, level - 1)
        right += Point(x + reach, level)
        boughs.moveTo(x, level - tall * 0.08)
        boughs.quadTo(x + reach * 0.4, level - tall * 0.02, x + reach, level)
        boughs.moveTo(x, level - tall * 0.05)
        boughs.quadTo(x + reach * 0.3, level, x + reach * 0.62, level + 1)
        boughs.moveTo(x, level - tall * 0.08)
        boughs.quadTo(x - reach * 0.4, level - tall * 0.02, x - reach, level)
    }
    for ((px, py) in right.asReversed()) body.lineTo(px, py)
    body.close()
    fill(body, ink.ground)
    if (!ink.isDark) fill(body, ink.etch, 0.45 * alpha)
    boughs.moveTo(x, y - tall)
    boughs.lineTo(x, y)
    stroke(boughs, min(1.0, 0.5 + tall / 160), ink.etch, alpha)
}

internal fun Press.cutSea(line: Double, light: Double, deep: Double) {
    val rows = buildList {
        var y = 1.0
        var gap = 2.4
        while (y < h - line + 20) {
            add(Row(y, gap))
            y += gap
            gap *= 1.055
        }
    }
    layer(
        shape = rectangle(-9.0, line, w + 18, h),
        rows = rows,
        box = Box(0.0, line, w, line + 0.001),
        warp = { u, v -> sin(u * (0.12 / (1 + (v - line) * 0.012)) + v * 1.7) * (v - line) * 0.018 },
    ) {
        ramp(line, h, deep + 0.22, deep + 0.06, deep)
        val random = seeded(7)
        repeat(90) {
            val t = random()
            val y = line + t.pow(1.5) * (h - line)
            val reach = 10 + t * w * 0.2
            val x = light + (random() - 0.5) * reach * 2
            spot(x, y, 8 + t * 40, 2 + t * 5, 1.0, 0.9)
        }
        repeat(26) {
            val t = random()
            spot(random() * w, line + t * (h - line), 20 + t * 60, 2 + t * 4, 0.6, 0.5)
        }
    }
}

internal fun Press.cloudBank(y: Double, size: Double, seed: Int, tone: Double, light: Double) {
    val random = seeded(seed)
    val puffs = buildList {
        var x = -size
        while (x < w + size) {
            add(Moon(x, y + (random() - 0.5) * size * 0.5, size * (0.45 + random() * 0.4)))
            x += size * (0.55 + random() * 0.35)
        }
    }
    val shape = puffShape(puffs, h + 9)
    stroke(shape, 2.2)
    layer(
        shape = shape,
        gap = clamp(size / 11, 1.8, 5.0),
        box = Box(0.0, y - size * 1.6, w, min(h, y + size * 3)),
        warp = { u, _ -> sin(u / size * 1.4).pow(2) * -size * 0.16 },
    ) {
        ramp(y - size, y + size * 1.8, tone * 0.6, tone * 0.3, 0.02)
        for ((x, py, r) in puffs) {
            spot(x, py + r * 0.4, r * 1.1, r, 0.03, 0.8)
            spot(x + r * sign(light - x) * 0.25, py - r * 0.45, r * 0.8, r * 0.6, 1.0, tone)
        }
    }
}

private class Tip(val x: Double, val y: Double, val turn: Double, val depth: Int)

internal fun Press.branch(season: Int, seed: Int, x: Double, y: Double, size: Double) {
    val random = seeded(seed)
    val tips = mutableListOf<Tip>()
    fun grow(px: Double, py: Double, length: Double, start: Double, width: Double, depth: Int) {
        var cx = px
        var cy = py
        var turn = start
        val path = Path()
        path.moveTo(cx, cy)
        repeat(5) { i ->
            turn += (random() - 0.5) * 0.36 + 0.05
            cx += cos(turn) * length / 5
            cy += sin(turn) * length / 5
            path.lineTo(cx, cy)
            tips += Tip(cx, cy, turn, depth)
            if (depth > 0 && i > 0) {
                grow(cx, cy, length * (0.5 - i * 0.05), turn + if (i % 2 == 1) 0.8 else -0.75, width * 0.55, depth - 1)
            }
        }
        stroke(path, width + 3, ink.ground)
        stroke(path, width)
    }
    grow(x, y, size, 0.32, max(1.6, size / 48), 2)
    val leaf = clamp(size * 0.052, 5.0, 14.0)
    tips.forEachIndexed { i, tip ->
        if (tip.depth == 2 && i < 12) return@forEachIndexed
        when {
            season == 3 -> if (i % 9 == 0) {
                fill(circle(tip.x, tip.y + 5, 2.6))
                stroke(circle(tip.x, tip.y + 5, 2.6), 0.7)
            }
            season == 0 -> if (i % 3 == 0) repeat(5) { p ->
                val petal = leafAt(tip.x, tip.y, leaf * 0.62, p * 72.0 + i * 20)
                fill(petal, if (ink.isDark) ink.leaf else ink.ground)
                stroke(petal, 0.7, ink.cut)
            }
            season == 2 && random() < 0.4 -> Unit
            else -> for (side in listOf(-1, 1)) {
                val turn = Math.toDegrees(tip.turn)
                val shape = leafAt(tip.x, tip.y, leaf * (0.8 + random() * 0.6), turn + side * (38 + random() * 24))
                fill(shape, if (season == 2 && random() < 0.55) ink.leaf else ink.ground)
                stroke(shape, 0.8)
            }
        }
    }
}

internal fun Press.candle(x: Double, y: Double, tall: Double, isLit: Boolean = true): Moon {
    val r = tall * 0.13
    val shape = Path().apply {
        moveTo(x - r, y)
        lineTo(x - r, y - tall)
        quadTo(x - r * 0.4, y - tall - r * 0.5, x, y - tall + r * 0.1)
        quadTo(x + r * 0.6, y - tall - r * 0.35, x + r, y - tall + r * 0.4)
        lineTo(x + r, y)
        quadTo(x, y + r * 0.7, x - r, y)
    }
    layer(
        shape = shape,
        gap = max(1.7, r / 4),
        edge = 1.0,
        box = Box(x - r, y - tall - r, x + r, y + r),
        warp = { u, _ -> (1 - ((u - x) / r).pow(2)) * r * 0.25 },
    ) {
        ramp(y - tall, y, if (isLit) 0.95 else 0.6, 0.4, 0.2)
        spot(x + r, y - tall / 2, r * 1.1, tall, 0.02, 0.8)
    }
    val drip = Path().apply {
        moveTo(x - r * 0.4, y - tall + r * 0.2)
        lineTo(x - r * 0.42, y - tall * 0.66)
        moveTo(x + r * 0.45, y - tall + r * 0.4)
        lineTo(x + r * 0.42, y - tall * 0.8)
        moveTo(x, y - tall)
        lineTo(x + 0.6, y - tall - r * 0.8)
    }
    stroke(drip)
    return Moon(x + 0.6, y - tall - r * 0.6, r)
}
