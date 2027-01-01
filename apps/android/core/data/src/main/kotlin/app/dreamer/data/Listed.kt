package app.dreamer.data

interface Dated {
    val key: String
    val time: String
}

data class Listed<T : Dated>(
    val items: List<T> = emptyList(),
    val cursor: String? = null,
    val isLoaded: Boolean = false,
    val isExtending: Boolean = false,
    val notice: String? = null,
) {
    fun refreshed(page: Page<T>): Listed<T> {
        val fresh = page.items.mapTo(HashSet(), Dated::key)
        val oldest = page.items.lastOrNull()?.time
        val isJoined = page.nextCursor != null && items.any { it.key in fresh }
        val older = if (isJoined && oldest != null) items.filter { it.time <= oldest && it.key !in fresh } else emptyList()
        return copy(
            items = page.items + older,
            cursor = if (older.isEmpty()) page.nextCursor else cursor,
            isLoaded = true,
            notice = null,
        )
    }

    fun extended(page: Page<T>) = copy(items = (items + page.items).distinctBy(Dated::key), cursor = page.nextCursor)

    fun with(item: T) = copy(items = listOf(item) + items.filter { it.key != item.key })

    fun without(key: String) = copy(items = items.filter { it.key != key })
}
