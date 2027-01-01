package app.dreamer.account

internal object Qr {
    private const val MAX_VERSION = 10
    private const val MASKS = 8
    private val checkLengths = intArrayOf(7, 10, 15, 20, 26, 18, 20, 24, 30, 18)
    private val blockCounts = intArrayOf(1, 1, 1, 1, 1, 2, 2, 2, 2, 4)

    fun encode(text: String) = grids(text).minBy(QrGrid::penalty).modules

    fun grids(text: String): List<QrGrid> {
        val bytes = text.encodeToByteArray()
        val version = (1..MAX_VERSION).first { 4 + lengthBits(it) + bytes.size * 8 <= dataLength(it) * 8 }
        val words = withChecks(version, dataWords(version, bytes))
        return List(MASKS) { QrGrid(version, it, words) }
    }

    private fun lengthBits(version: Int) = if (version < 10) 8 else 16

    private fun wordCount(version: Int): Int {
        var modules = (16 * version + 128) * version + 64
        if (version >= 2) {
            val aligned = version / 7 + 2
            modules -= (25 * aligned - 10) * aligned - 55
            if (version >= 7) modules -= 36
        }
        return modules / 8
    }

    private fun dataLength(version: Int) = wordCount(version) - checkLengths[version - 1] * blockCounts[version - 1]

    private fun dataWords(version: Int, bytes: ByteArray): IntArray {
        val words = IntArray(dataLength(version))
        var place = 0
        fun put(value: Int, length: Int) {
            for (bit in length - 1 downTo 0) {
                if ((value shr bit) and 1 == 1) words[place / 8] = words[place / 8] or (0x80 shr (place % 8))
                place++
            }
        }
        put(4, 4)
        put(bytes.size, lengthBits(version))
        for (byte in bytes) put(byte.toInt() and 0xFF, 8)
        val end = (minOf(place + 4, words.size * 8) + 7) / 8
        for (index in end until words.size) words[index] = if ((index - end) % 2 == 0) 0xEC else 0x11
        return words
    }

    private fun withChecks(version: Int, data: IntArray): IntArray {
        val blocks = blockCounts[version - 1]
        val checkLength = checkLengths[version - 1]
        val divisor = divisor(checkLength)
        val shorter = data.size / blocks
        val firstLong = blocks - data.size % blocks
        var start = 0
        val parts = List(blocks) { index ->
            val end = start + shorter + if (index >= firstLong) 1 else 0
            data.copyOfRange(start, end).also { start = end }
        }
        val checks = parts.map { remainder(it, divisor) }
        return buildList {
            for (index in 0..shorter) for (part in parts) part.getOrNull(index)?.let(::add)
            for (index in 0 until checkLength) for (check in checks) add(check[index])
        }.toIntArray()
    }

    private fun multiply(one: Int, other: Int): Int {
        var product = 0
        for (bit in 7 downTo 0) {
            product = (product shl 1) xor ((product ushr 7) * 0x11D)
            product = product xor (((other ushr bit) and 1) * one)
        }
        return product
    }

    private fun divisor(degree: Int): IntArray {
        val result = IntArray(degree).also { it[degree - 1] = 1 }
        var root = 1
        repeat(degree) {
            for (index in 0 until degree) {
                result[index] = multiply(result[index], root)
                if (index + 1 < degree) result[index] = result[index] xor result[index + 1]
            }
            root = multiply(root, 2)
        }
        return result
    }

    private fun remainder(data: IntArray, divisor: IntArray): IntArray {
        val result = IntArray(divisor.size)
        for (word in data) {
            val factor = word xor result[0]
            result.copyInto(result, 0, 1)
            result[result.size - 1] = 0
            for (index in divisor.indices) result[index] = result[index] xor multiply(divisor[index], factor)
        }
        return result
    }
}
