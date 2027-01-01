package app.dreamer.account

import kotlin.math.abs

private val finder = booleanArrayOf(true, false, true, true, true, false, true)

internal class QrGrid(private val version: Int, mask: Int, words: IntArray) {
    private val size = version * 4 + 17
    private val isFixed = Array(size) { BooleanArray(size) }

    val modules = Array(size) { BooleanArray(size) }

    init {
        drawPatterns()
        drawFormat(mask)
        drawVersion()
        drawWords(words)
        applyMask(mask)
    }

    private fun fix(x: Int, y: Int, isDark: Boolean) {
        modules[y][x] = isDark
        isFixed[y][x] = true
    }

    private fun drawPatterns() {
        for (index in 0 until size) {
            fix(6, index, index % 2 == 0)
            fix(index, 6, index % 2 == 0)
        }
        for ((x, y) in listOf(3 to 3, size - 4 to 3, 3 to size - 4)) drawRings(x, y, 4) { it != 2 && it != 4 }
        val places = alignments()
        val last = places.lastIndex
        for (row in places.indices) for (column in places.indices) {
            val isCorner = row == 0 && column == 0 || row == 0 && column == last || row == last && column == 0
            if (!isCorner) drawRings(places[row], places[column], 2) { it != 1 }
        }
    }

    private fun drawRings(x: Int, y: Int, radius: Int, isDark: (Int) -> Boolean) {
        for (dy in -radius..radius) for (dx in -radius..radius) {
            if (x + dx in 0 until size && y + dy in 0 until size) fix(x + dx, y + dy, isDark(maxOf(abs(dx), abs(dy))))
        }
    }

    private fun alignments(): List<Int> {
        if (version == 1) return emptyList()
        val count = version / 7 + 2
        val step = (version * 4 + count * 2 + 1) / (count * 2 - 2) * 2
        return listOf(6) + List(count - 1) { size - 7 - (count - 2 - it) * step }
    }

    private fun drawFormat(mask: Int) {
        val data = (1 shl 3) or mask
        var rest = data
        repeat(10) { rest = (rest shl 1) xor ((rest ushr 9) * 0x537) }
        val bits = ((data shl 10) or rest) xor 0x5412
        fun isDark(index: Int) = (bits ushr index) and 1 == 1
        for (index in 0..5) fix(8, index, isDark(index))
        fix(8, 7, isDark(6))
        fix(8, 8, isDark(7))
        fix(7, 8, isDark(8))
        for (index in 9..14) fix(14 - index, 8, isDark(index))
        for (index in 0..7) fix(size - 1 - index, 8, isDark(index))
        for (index in 8..14) fix(8, size - 15 + index, isDark(index))
        fix(8, size - 8, true)
    }

    private fun drawVersion() {
        if (version < 7) return
        var rest = version
        repeat(12) { rest = (rest shl 1) xor ((rest ushr 11) * 0x1F25) }
        val bits = (version shl 12) or rest
        for (index in 0 until 18) {
            val isDark = (bits ushr index) and 1 == 1
            val near = size - 11 + index % 3
            fix(near, index / 3, isDark)
            fix(index / 3, near, isDark)
        }
    }

    private fun drawWords(words: IntArray) {
        var place = 0
        for (pair in size - 1 downTo 1 step 2) {
            val right = if (pair <= 6) pair - 1 else pair
            val isUp = (right + 1) and 2 == 0
            for (step in 0 until size) for (x in right downTo right - 1) {
                val y = if (isUp) size - 1 - step else step
                if (isFixed[y][x] || place >= words.size * 8) continue
                modules[y][x] = (words[place / 8] shr (7 - place % 8)) and 1 == 1
                place++
            }
        }
    }

    private fun applyMask(mask: Int) {
        for (y in 0 until size) for (x in 0 until size) {
            val rest = when (mask) {
                0 -> (x + y) % 2
                1 -> y % 2
                2 -> x % 3
                3 -> (x + y) % 3
                4 -> (x / 3 + y / 2) % 2
                5 -> x * y % 2 + x * y % 3
                6 -> (x * y % 2 + x * y % 3) % 2
                else -> ((x + y) % 2 + x * y % 3) % 2
            }
            if (rest == 0 && !isFixed[y][x]) modules[y][x] = !modules[y][x]
        }
    }

    fun penalty(): Int {
        val columns = List(size) { x -> BooleanArray(size) { y -> modules[y][x] } }
        var total = modules.sumOf { penaltyOf(it) } + columns.sumOf { penaltyOf(it) }
        for (y in 0 until size - 1) for (x in 0 until size - 1) {
            val isDark = modules[y][x]
            if (isDark == modules[y][x + 1] && isDark == modules[y + 1][x] && isDark == modules[y + 1][x + 1]) total += 3
        }
        val dark = modules.sumOf { row -> row.count { it } }
        val area = size * size
        return total + ((abs(dark * 20 - area * 10) + area - 1) / area - 1).coerceAtLeast(0) * 10
    }

    private fun penaltyOf(line: BooleanArray): Int {
        var total = 0
        var start = 0
        for (index in 1..size) {
            if (index < size && line[index] == line[start]) continue
            if (index - start >= 5) total += index - start - 2
            start = index
        }
        fun isDark(index: Int) = index in 0 until size && line[index]
        for (index in 0..size - 7) {
            if (!finder.indices.all { line[index + it] == finder[it] }) continue
            if ((1..4).none { isDark(index - it) }) total += 40
            if ((7..10).none { isDark(index + it) }) total += 40
        }
        return total
    }
}
