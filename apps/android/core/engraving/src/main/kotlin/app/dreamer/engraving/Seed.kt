package app.dreamer.engraving

import kotlin.math.floor
import kotlin.math.sin

internal const val TAU = Math.PI * 2

fun hashOf(text: String): Int = text.codePoints().toArray().fold(7) { sum, point -> sum * 31 + point }

fun seeded(start: Int): () -> Double {
    var seed = start
    return {
        seed += 0x6d2b79f5
        var t = (seed xor (seed ushr 15)) * (1 or seed)
        t = (t + (t xor (t ushr 7)) * (61 or t)) xor t
        (t xor (t ushr 14)).toUInt().toDouble() / 4294967296.0
    }
}

internal fun mix(from: Double, to: Double, share: Double) = from + (to - from) * share

internal fun ease(t: Double) = t * t * (3 - 2 * t)

internal fun clamp(value: Double, low: Double = 0.0, high: Double = 1.0) = value.coerceIn(low, high)

internal fun grain(n: Double): Double {
    val s = sin(n * 127.1) * 43758.5453
    return s - floor(s)
}

internal fun wave(x: Double, seed: Double): Double {
    val i = floor(x)
    return mix(grain(i + seed * 57), grain(i + 1 + seed * 57), ease(x - i))
}
