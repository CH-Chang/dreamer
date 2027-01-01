package app.dreamer.data

import java.util.concurrent.atomic.AtomicReference
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.transformLatest

sealed interface Loaded<out T> {
    data object Waiting : Loaded<Nothing>
    data class Failed(val notice: String) : Loaded<Nothing>
    data class Ready<T>(val value: T) : Loaded<T>
}

suspend fun <T> attempt(block: suspend () -> T): Loaded<T> = try {
    Loaded.Ready(block())
} catch (error: CancellationException) {
    throw error
} catch (error: Exception) {
    Loaded.Failed(error.notice)
}

@OptIn(ExperimentalCoroutinesApi::class)
fun <T> Flow<*>.load(block: suspend () -> T): Flow<Loaded<T>> {
    val kept = AtomicReference<Loaded<T>>(Loaded.Waiting)
    return transformLatest {
        emit(kept.get())
        val result = attempt(block)
        if (result is Loaded.Ready) kept.set(result)
        emit(if (kept.get() is Loaded.Ready) kept.get() else result)
    }.distinctUntilChanged()
}

@OptIn(ExperimentalCoroutinesApi::class)
fun <K, T> Flow<K>.follow(open: (K) -> Flow<T>): Flow<T> {
    val current = AtomicReference<Pair<K, Flow<T>>?>(null)
    return distinctUntilChanged().flatMapLatest { key ->
        val opened = current.get()?.takeIf { it.first == key } ?: (key to open(key)).also(current::set)
        opened.second
    }
}
