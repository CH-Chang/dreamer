package app.dreamer.data

import java.util.concurrent.atomic.AtomicInteger
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

class LiveList<T : Dated> internal constructor(private val load: suspend (String?) -> Page<T>) {
    private val current = MutableStateFlow(Listed<T>())
    private val version = AtomicInteger()
    private val turn = Mutex()

    val state = current.asStateFlow()

    suspend fun refresh(isWhole: Boolean = false) = turn.withLock {
        do {
            val seen = version.get()
            val wanted = if (isWhole) current.value.items.size else 0
            val result = attempt { first(wanted) }
            val isStale = version.get() != seen
            if (!isStale) current.update {
                when (result) {
                    is Loaded.Ready -> it.refreshed(result.value)
                    is Loaded.Failed -> it.copy(notice = result.notice)
                    Loaded.Waiting -> it
                }
            }
        } while (isStale)
    }

    suspend fun extend() {
        val cursor = current.value.cursor ?: return
        if (current.value.isExtending) return
        current.update { it.copy(isExtending = true, notice = null) }
        try {
            val result = attempt { load(cursor) }
            current.update {
                when {
                    it.cursor != cursor -> it
                    result is Loaded.Ready -> it.extended(result.value)
                    else -> it.copy(notice = (result as? Loaded.Failed)?.notice)
                }
            }
        } finally {
            current.update { it.copy(isExtending = false) }
        }
    }

    fun change(change: (Listed<T>) -> Listed<T>) {
        version.incrementAndGet()
        current.update(change)
    }

    internal fun clear() = change { Listed() }

    private suspend fun first(wanted: Int): Page<T> {
        var page = load(null)
        while (page.items.size < wanted) {
            val next = load(page.nextCursor ?: break)
            page = Page(page.items + next.items, next.nextCursor)
        }
        return page
    }
}
