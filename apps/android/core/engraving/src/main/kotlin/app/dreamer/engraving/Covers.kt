package app.dreamer.engraving

import android.graphics.Matrix
import android.graphics.Path
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

internal fun Press.cutCover(kind: CoverKind, seed: Int): Living = when (kind) {
    CoverKind.Sea -> cutSeaCover(seed)
    CoverKind.Forest -> cutForestCover(seed)
    CoverKind.Flight -> cutFlightCover(seed)
    CoverKind.Night -> cutNightCover(seed)
    CoverKind.House -> cutHouseCover(seed)
    CoverKind.Road -> cutRoadCover(seed)
}

private fun Press.fish(x: Double, y: Double, size: Double, turn: Double) {
    fun of(d: String) = placed(d, x, y, size, turn)
    val body = of("M1 0C.7 -.3 .1 -.34 -.5 -.04L-1 -.3L-.86 0L-1 .3L-.5 .04C.1 .34 .7 .3 1 0Z")
    fill(body, ink.ground)
    stroke(body, if (size > 9) 1.0 else 0.8, ink.line)
    if (size < 7) return
    stroke(
        of("M.62 -.18C.52 -.06 .52 .06 .62 .18M.36 -.1L.36 .14M.16 -.12L.16 .14M-.04 -.1L-.04 .1M-.24 -.06L-.24 .06M.2 -.26L-.05 -.42L-.12 -.2"),
        0.8,
        ink.line,
    )
    fill(of("M.78 -.06a.05 .05 0 1 0 .01 0Z"), ink.line)
}

private fun Press.feather(x: Double, y: Double, long: Double, turn: Double) {
    fun of(d: String) = placed(d, x, y, long, turn)
    val box = Box(x - long, y - long, x + long, y + long)
    for (side in listOf(-1, 1)) {
        val isUpper = side < 0
        val half = buildString {
            append("M.2 0")
            for (i in 0..26) {
                val t = i / 26.0
                val notch = if (i == if (isUpper) 15 else 9) 0.7 else 1.0
                val reach = sin(t.pow(0.72) * PI).coerceAtLeast(0.0).pow(0.75) * (if (isUpper) 0.072 else 0.105) * notch
                append("L${(0.2 + t * 0.8).toFloat()} ${(side * reach + sin(t * 2.4) * 0.03).toFloat()}")
            }
            append("C.7 .03 .4 .01 .2 0Z")
        }
        layer(
            shape = of(half),
            gap = clamp(long / 96, 1.7, 4.2),
            angle = Math.toRadians(turn) + side * 0.62,
            box = box,
            edge = 1.0,
        ) {
            ramp(y - long, y + long, if (isUpper) 0.95 else 0.6, if (isUpper) 0.7 else 0.35)
            spot(x, y, long * 0.5, long * 0.5, 0.2, 0.5)
        }
    }
    val quill = of("M-.02 .015C.3 .01 .7 .045 .99 .02")
    stroke(quill, max(2.4, long / 70), ink.ground)
    stroke(quill, max(1.1, long / 150), ink.line)
}

private fun Press.cutSeaCover(seed: Int): Living {
    val u = w / 400
    val root = sqrt(u)
    val floor = h * 0.8
    val r = min(w * 0.25, h * 0.2)
    val moon = Moon(w * 0.6, floor - r * 0.62, r)
    val random = seeded(seed)
    layer(
        gap = max(1.9, 5.6 * root),
        warp = { x, y -> sin(x * 0.011 / root + y * 0.012) * 6 * u + sin(x * 0.034 + y * 0.02) * 1.2 * u },
    ) {
        ramp(0.0, h, 0.46, 0.17, 0.08, 0.05)
        repeat(7) { i ->
            val x = w * (0.1 + i * 0.15 + random() * 0.05)
            val beam = toned(0.95, 0.05 + random() * 0.09)
            for (spread in listOf(0.2, 0.5, 0.8, 1.1, 1.4)) {
                val foot = x - w * 0.04 + (x - w / 2) * 0.35
                val path = Path()
                path.moveTo(x - w * 0.022 * spread, 0.0)
                path.lineTo(x + w * 0.022 * spread, 0.0)
                path.lineTo(foot + w * 0.06 * spread, floor)
                path.lineTo(foot - w * 0.06 * spread, floor)
                path.close()
                drawPath(path, beam)
            }
        }
        spot(moon.x, moon.y, r * 2.3, r * 2.3, 0.72, 0.95, 0.3)
    }
    cutMoon(moon, 0.46)
    val sand = ridgeOf(seed, floor + h * 0.03, h * 0.07, w * 0.42)
    cutHill(sand, 0.62, 0.24, 0.06, gap = max(1.9, 4.6 * root), light = 0.6)
    repeat(17) { i ->
        val a = 3.5 + i / 16.0 * 2.7
        val x = w * 0.42 + cos(a) * w * (0.34 + random() * 0.09)
        val y = h * 0.44 + sin(a) * h * (0.19 + random() * 0.05)
        fish(x, y, (5 + random() * 11) * u, Math.toDegrees(a) + 92)
    }
    val kelp = Path()
    repeat(3) { i ->
        val x = w * (0.03 + i * 0.05)
        val tall = h * (0.34 - i * 0.09 + random() * 0.06)
        var k = 0
        while (k * 9 * u < tall) {
            val y = k * 9 * u
            val px = x + sin(y * 0.03 / u + i) * 8 * u
            val py = floor + h * 0.05 - y
            if (k == 0) kelp.moveTo(px, py) else kelp.lineTo(px, py)
            val leaf = leafAt(px, py, 15 * u, if (k % 2 == 1) -28.0 else -152.0)
            fill(leaf, ink.ground)
            stroke(leaf, 0.8)
            k++
        }
    }
    stroke(kelp, 1.1)
    val v = u * 1.5
    val fx = w * 0.25
    val fy = sand(w * 0.25) + 14 * u
    fun of(d: String) = placed(d, fx, fy, v)
    layer(
        shape = of("M-4 -37C-11 -32 -10 -12 -15 0L12 0C9 -12 10 -30 4 -37ZM5 -31L17 -22L15 -19L5 -23Z"),
        gap = max(1.8, 2.8 * v),
        angle = 1.4,
        edge = 1.2,
        box = Box(fx - 18 * v, fy - 40 * v, fx + 18 * v, fy),
    ) {
        ramp(fy - 40 * v, fy, 0.34, 0.1)
        spot(fx + 14 * v, fy - 20 * v, 13 * v, 28 * v, 1.0, 0.9)
    }
    val face = of("M-5 -43C-5 -36 5 -36 5.5 -43C5.5 -47 3 -50 0 -50C-3 -50 -5 -47 -5 -43Z")
    val hair = of("M3 -50C-3 -53 -8 -48 -7 -40C-7 -34 -10 -32 -9 -28C-4 -30 -3 -36 -2 -42C0 -45 3 -46 5 -46Z")
    fill(face, if (ink.isDark) ink.leaf else ink.ground)
    stroke(face, 1.1)
    fill(hair, ink.cut)
    stroke(hair)
    return Living(bubbles = Box(0.0, h * 0.12, w, floor * 0.5), rings = Moon(moon.x, floor + h * 0.04, r))
}

private fun Press.cutForestCover(seed: Int): Living {
    val u = w / 400
    val root = sqrt(u)
    val random = seeded(seed)
    val track = h * 0.76
    val moon = Moon(w * 0.62, h * 0.24, min(w * 0.15, h * 0.12))
    cutSky(22.0, seed, moon, track, gap = max(1.9, 5.2 * root))
    cutMoon(moon, 0.4)
    repeat(3) { row ->
        repeat(13) { i ->
            val x = (i + random() * 0.8) / 12 * w
            pine(x, track - (2 - row) * h * 0.035, h * (0.16 + row * 0.07 + random() * 0.1), random, 0.45 + row * 0.25)
        }
    }
    cutHill(ridgeOf(seed, track + 4 * u, 6 * u, w * 0.4), 0.4, 0.14, 0.04, gap = max(1.9, 4.6 * root), light = 0.4)
    val tall = h * 0.092
    repeat(3) { car ->
        val long = w * 0.44
        val x = w * -0.16 + car * (long + 7 * u)
        val y = track - tall - 7 * u
        layer(
            shape = roundRectangle(x, y, long, tall, tall * 0.3, 3 * u),
            gap = max(1.7, 3 * u),
            edge = 1.1,
            box = Box(x, y, x + long, y + tall),
        ) { ramp(y, y + tall, 0.75, 0.2, 0.12, 0.05) }
        repeat(6) { i ->
            val pane = roundRectangle(x + long * (0.06 + i * 0.152), y + tall * 0.26, long * 0.11, tall * 0.36, 2 * u)
            fill(pane)
            stroke(pane, 1.0, ink.cut)
        }
        for (at in listOf(0.16, 0.26, 0.74, 0.84)) {
            val wheel = circle(x + long * at, y + tall + 3 * u, 5 * u)
            fill(wheel, ink.ground)
            stroke(wheel, 1.1)
        }
    }
    val rail = Path()
    rail.moveTo(0.0, track + 2 * u)
    rail.lineTo(w, track + 2 * u)
    stroke(rail, 1.2)
    for ((at, wide) in listOf(0.07 to 0.1, 0.36 to 0.05, 0.84 to 0.14)) {
        val x = w * at
        val r = w * wide / 2
        val trunk = Path().apply {
            moveTo(x - r, -9.0)
            cubicTo(x - r * 0.8, h * 0.4, x - r, h * 0.7, x - r * 1.9, h * 0.93)
            lineTo(x + r * 2, h * 0.93)
            cubicTo(x + r, h * 0.7, x + r * 0.9, h * 0.4, x + r * 1.1, -9.0)
            close()
        }
        layer(
            shape = trunk,
            gap = max(1.8, r / 5),
            angle = 0.12,
            cross = 1.3,
            edge = 1.3,
            box = Box(x - r * 2, 0.0, x + r * 2, h * 0.94),
            warp = { v, _ -> -(1 - ((v - x) / r).pow(2)) * r * 0.3 },
        ) {
            ramp(0.0, h, 0.2, 0.1, 0.06)
            spot(x + r * if (at < 0.6) 1 else -1, h * 0.4, r * 0.9, h * 0.6, 0.95, 0.9)
        }
    }
    val fern = Path()
    repeat(26) {
        val x = random() * w
        val y = h * (0.9 + random() * 0.1)
        for (j in -3..3) {
            fern.moveTo(x, y)
            fern.quadTo(x + j * 5 * u, y - 18 * u, x + j * 9 * u, y - (26 - abs(j) * 5) * u)
        }
    }
    stroke(fern, 0.9)
    return Living(leaves = Box(0.0, 0.0, w, h * 0.85))
}

private class Roof(val at: Double, val wide: Double, val up: Double)

private fun Press.cutFlightCover(seed: Int): Living {
    val u = w / 400
    val root = sqrt(u)
    val moon = Moon(w * 0.68, h * 0.24, min(w * 0.19, h * 0.15))
    cutSky(4.9, seed, moon, h * 0.8, gap = max(1.9, 5.6 * root))
    cutMoon(moon, 0.56)
    cloudBank(h * 0.66, w * 0.13, seed, 0.6, w * 0.68)
    cloudBank(h * 0.77, w * 0.19, seed + 4, 0.85, w * 0.68)
    for (roof in listOf(Roof(-0.06, 0.2, 0.1), Roof(0.2, 0.26, 0.06), Roof(0.5, 0.24, 0.11), Roof(0.78, 0.3, 0.07))) {
        val x = w * roof.at
        val long = w * roof.wide
        val y = h * (0.95 - roof.up)
        layer(
            shape = rectangle(x, y + long * 0.34, long, h),
            gap = max(1.8, 3.6 * root),
            edge = 1.0,
            box = Box(x, y, x + long, h),
        ) { ramp(y, h, 0.14, 0.05) }
        val tiles = Path().apply {
            moveTo(x - long * 0.12, y + long * 0.34)
            quadTo(x + long * 0.2, y + long * 0.2, x + long * 0.3, y)
            lineTo(x + long * 0.78, y)
            quadTo(x + long * 0.88, y + long * 0.2, x + long * 1.14, y + long * 0.34)
            close()
        }
        layer(
            shape = tiles,
            gap = max(1.7, 3.6 * u),
            angle = 1.45,
            edge = 1.1,
            box = Box(x - long * 0.2, y, x + long * 1.2, y + long * 0.4),
        ) { ramp(y, y + long * 0.4, 0.85, 0.25) }
        val pane = rectangle(x + long * 0.42, y + long * 0.5, long * 0.16, long * 0.22)
        fill(pane)
        stroke(pane, 1.0, ink.cut)
    }
    val wind = Path()
    for ((x, y, long) in listOf(Triple(0.04, 0.2, 0.36), Triple(0.1, 0.23, 0.22), Triple(0.46, 0.5, 0.5), Triple(0.58, 0.53, 0.3))) {
        wind.moveTo(w * x, h * y)
        wind.cubicTo(
            w * (x + long * 0.4), h * (y - 0.03), w * (x + long * 0.6), h * (y + 0.03), w * (x + long), h * (y - 0.01),
        )
    }
    stroke(wind, 1.0, ink.line, 0.7)
    feather(w * 0.12, h * 0.68, min(w * 0.86, h * 0.62), -48.0)
    val birds = Path()
    for ((x, y, s) in listOf(Triple(0.16, 0.12, 9.0), Triple(0.25, 0.09, 7.0), Triple(0.31, 0.13, 6.0), Triple(0.22, 0.16, 5.0))) {
        birds.moveTo(w * x - s * u, h * y - s * 0.5 * u)
        birds.quadTo(w * x - s * 0.4 * u, h * y - s * 0.6 * u, w * x, h * y)
        birds.quadTo(w * x + s * 0.4 * u, h * y - s * 0.6 * u, w * x + s * u, h * y - s * 0.5 * u)
    }
    stroke(birds, 1.4, ink.line)
    return Living(feathers = Box(0.0, 0.0, w, h * 0.8))
}

private fun arch(x: Double, y: Double, r: Double, foot: Double) = Path().apply {
    moveTo(x - r, foot)
    lineTo(x - r, y)
    dome(x, y, r)
    lineTo(x + r, foot)
    close()
}

private fun Press.cutNightCover(seed: Int): Living {
    val root = sqrt(w / 400)
    val x = w * 0.5
    val y = h * 0.36
    val r = min(w * 0.3, h * 0.24)
    val foot = h * 0.74
    val gap = max(1.9, 5.2 * root)
    val door = arch(x, y, r, foot)
    layer(gap = gap, angle = 1.57) {
        ramp(0.0, h, 0.03, 0.12, 0.2)
        spot(x, y + r, r * 2, r * 2.6, 0.5, 0.8, 0.4)
    }
    val bricks = Path()
    repeat(15) { k ->
        val a = PI + k / 14.0 * PI
        bricks.moveTo(x + cos(a) * r * 1.05, y + sin(a) * r * 1.05)
        bricks.lineTo(x + cos(a) * r * 1.24, y + sin(a) * r * 1.24)
    }
    layer(shape = arch(x, y, r * 1.24, foot), gap = gap, edge = 1.2) { ramp(y - r, foot, 0.7, 0.4, 0.3) }
    stroke(bricks, 1.2, ink.cut)
    canvas.save()
    canvas.clipPath(door)
    val moon = Moon(x + r * 0.2, y + r * 0.12, r * 0.36)
    fill(door, ink.ground)
    cutSky(23.0, seed, moon, foot, gap = gap)
    cutMoon(moon, 0.2)
    val random = seeded(seed)
    repeat(22) {
        val sx = x + (random() - 0.5) * r * 1.9
        val sy = y - r + random() * (foot - y + r)
        val star = starShape(sx, sy, (2.5 + random() * 5) * root)
        if (hypot(sx - moon.x, sy - moon.y) >= moon.radius * 1.3) {
            stroke(star, 2.4, ink.ground)
            fill(star)
        }
    }
    canvas.restore()
    stroke(door, 1.3)
    repeat(7) { i ->
        val top = foot + (h - foot) * i / 6
        val half = r * (1.3 + i * 0.32)
        val tread = max(1.8, 3.4 * root)
        layer(
            shape = rectangle(x - half, top, half * 2, h - top),
            rows = List(60) { Row((it + 1.2) * tread, tread) },
            edge = 1.1,
            box = Box(x - half, top, x + half, top + 0.001),
        ) {
            ramp(top, top + (h - foot) / 6, 0.5, 0.06)
            spot(x, top, r * (1 + i * 0.1), (h - foot) / 7, 1.0, 0.9)
        }
    }
    return Living(sparks = Box(x - r, y - r, x + r, foot))
}

private class Part(val d: String, val angle: Double, val top: Double, val low: Double)

private fun Press.cutHouseCover(seed: Int): Living {
    val u = w / 400
    val root = sqrt(u)
    val gap = max(1.9, 5.2 * root)
    val random = seeded(seed)
    val moon = Moon(w * 0.26, h * 0.22, min(w * 0.13, h * 0.11))
    cutSky(21.0, seed, moon, h * 0.74, gap = gap)
    cutMoon(moon, 0.36)
    repeat(16) {
        val x = random() * w
        val y = random() * h * 0.42
        val star = starShape(x, y, (2 + random() * 4) * root)
        if (hypot(x - moon.x, y - moon.y) >= moon.radius * 1.3) {
            stroke(star, 2.4, ink.ground)
            fill(star)
        }
    }
    cutHill(ridgeOf(seed + 2, h * 0.72, h * 0.12, w * 0.3), 0.3, 0.14, 0.08, gap = gap, light = 0.3)
    val hill: Ridge = { h * (0.7 + (it / w - 0.6).pow(2) * 0.5) }
    cutHill(hill, 0.55, 0.18, 0.05, gap = gap, light = 0.6, cross = 1.0)

    val size = min(w * 0.36, h * 0.27)
    val x = w * 0.6
    val y = h * 0.72
    for ((at, tall) in listOf(-0.86 to 0.9, -1.12 to 0.62, 0.9 to 1.1, 1.16 to 0.74)) {
        pine(x + at * size, hill(x + at * size) + 5 * u, tall * size, random)
    }
    fun of(d: String) = placed(d, x, y, size)
    val box = Box(x - size, y - size * 1.2, x + size, y + size * 0.1)
    val fine = max(1.7, 3.2 * root)
    val parts = listOf(
        Part("M.2 -.62L.2 -.98L.31 -.98L.31 -.62Z", 0.0, 0.6, 0.3),
        Part("M-.42 0L-.42 -.44L0 -.86L.42 -.44L.42 0Z", 0.0, 0.3, 0.12),
        Part("M-.54 -.36L0 -.92L.54 -.36L.46 -.32L0 -.79L-.46 -.32Z", 1.2, 0.95, 0.6),
    )
    for (part in parts) {
        layer(shape = of(part.d), gap = fine, angle = part.angle, edge = 1.2, box = box) {
            ramp(y - size, y, part.top, part.low)
        }
    }
    val openings = listOf(
        "M-.3 -.34L-.12 -.34L-.12 -.14L-.3 -.14Z",
        "M.14 -.34L.32 -.34L.32 -.14L.14 -.14Z",
        "M-.07 0L-.07 -.2C-.07 -.3 .07 -.3 .07 -.2L.07 0Z",
        "M.07 -.55A.07 .07 0 1 1 -.07 -.55A.07 .07 0 1 1 .07 -.55Z",
    )
    for (d in openings) {
        fill(of(d))
        stroke(of(d), 1.0, ink.cut)
    }
    stroke(of("M-.21 -.34L-.21 -.14M-.3 -.24L-.12 -.24M.23 -.34L.23 -.14M.14 -.24L.32 -.24"), 1.0, ink.cut)
    val smoke = of("M.25 -1.02C.1 -1.14 .42 -1.22 .3 -1.38C.2 -1.5 .46 -1.56 .4 -1.74")
    stroke(smoke, 3.4, ink.ground)
    stroke(smoke, 1.1, ink.line)
    layer(
        shape = of("M-.07 0C-.12 .2 .3 .3 .1 .6C0 .8 -.5 .9 -.6 1.5L.3 1.5C.2 1 .5 .8 .44 .55C.4 .3 .1 .2 .07 0Z"),
        gap = fine,
        edge = 1.0,
    ) { ramp(y, h, 0.95, 0.4) }
    return Living(sparks = Box(0.0, h * 0.3, w, h * 0.8))
}

private fun Press.cutRoadCover(seed: Int): Living {
    val root = sqrt(w / 400)
    val gap = max(1.9, 5.2 * root)
    val line = h * 0.52
    val lean = if (seed % 2 == 1) 1 else -1
    val moon = Moon(w * (0.5 + lean * 0.12), h * 0.27, min(w * 0.17, h * 0.13))
    cutSky(20.0, seed, moon, line, gap = gap)
    cutMoon(moon, 0.6)
    cutHill(ridgeOf(seed, line + h * 0.02, h * 0.12, w * 0.3), 0.4, 0.2, 0.1, gap = gap, light = 0.5)
    cutHill(ridgeOf(seed + 5, line + h * 0.05, h * 0.04, w * 0.5), 0.34, 0.14, 0.05, gap = gap, light = 0.5)

    fun middle(t: Double) = w * (0.5 + lean * (sin(t.pow(0.6) * 6.4) * 0.17 * sqrt(t) + (1 - t) * 0.12))
    fun half(t: Double) = w * (0.004 + 0.26 * t.pow(1.7))
    fun level(t: Double) = mix(line + h * 0.03, h + 9, t)
    val bends = List(41) { it / 40.0 }
    val road = Path()
    bends.forEachIndexed { i, t ->
        if (i == 0) road.moveTo(middle(t) - half(t), level(t)) else road.lineTo(middle(t) - half(t), level(t))
    }
    for (t in bends.asReversed()) road.lineTo(middle(t) + half(t), level(t))
    road.close()
    layer(shape = road, gap = gap, edge = 1.2) { ramp(line, h, 0.95, 0.5, 0.24) }
    val marks = Path()
    var mark = 0.2
    while (mark < 1) {
        marks.moveTo(middle(mark), level(mark))
        marks.lineTo(middle(mark * 1.06), level(mark * 1.06))
        mark *= 1.16
    }
    stroke(marks, 2.4 * root, ink.cut)

    listOf(0.1, 0.17, 0.27, 0.42, 0.64).forEachIndexed { i, t ->
        val side = if (i % 2 == 1) 1 else -1
        val tall = h * (0.03 + t * 0.52)
        val x = middle(t) + side * (half(t) + w * 0.03 + t * w * 0.05)
        val y = level(t)
        val post = placed("M0 0L0 -.92C0 -1.02 .16 -1.02 .2 -.94M-.03 0L.03 0", x, y, tall)
        if (side > 0) post.transform(Matrix().apply { setScale(-1f, 1f, x.toFloat(), 0f) })
        stroke(post, 3.4 * root, ink.ground)
        stroke(post, 1.2 + t, ink.line)
        val lampX = x - side * tall * 0.2
        val lampY = y - tall * 0.9
        val lamp = max(1.4, tall * 0.042)
        fill(circle(lampX, lampY, lamp * 1.6), ink.ground)
        fill(circle(lampX, lampY, lamp))
        stroke(circle(lampX, lampY, lamp * 1.6), 0.8, ink.line)
    }
    return Living(leaves = Box(0.0, 0.0, w, h * 0.9))
}
