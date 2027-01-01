package app.dreamer.messages

private const val FEW = 3

internal class Arrivals {
    private val seen = HashSet<String>()
    private val fresh = HashSet<String>()

    fun note(keys: List<String>) {
        if (seen.isNotEmpty()) keys.takeWhile { it !in seen }.takeIf { it.size <= FEW }?.let(fresh::addAll)
        seen += keys
    }

    fun take(key: String) = fresh.remove(key)
}
