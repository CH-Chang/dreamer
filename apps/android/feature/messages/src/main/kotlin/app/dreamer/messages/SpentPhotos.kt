package app.dreamer.messages

import app.dreamer.data.AccountRepository
import app.dreamer.data.Drive
import app.dreamer.data.GoogleAccess
import app.dreamer.data.MessageRepository
import app.dreamer.data.attempt
import app.dreamer.data.onChange
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

private val readableFor = 65.seconds

@Singleton
internal class SpentPhotos @Inject constructor(
    private val messages: MessageRepository,
    private val drive: Drive,
    private val google: GoogleAccess,
    account: AccountRepository,
    private val scope: CoroutineScope,
) {
    private val turn = Mutex()
    private val later = MutableSharedFlow<Unit>(extraBufferCapacity = 1, onBufferOverflow = BufferOverflow.DROP_OLDEST)
    private val reported = ConcurrentHashMap.newKeySet<String>()

    init {
        account.onChange(scope) { reported.clear() }
        scope.launch {
            google.hasDrive.distinctUntilChanged().filter { it }.collect {
                reported.clear()
                clean()
            }
        }
        scope.launch {
            later.collect {
                delay(readableFor)
                clean()
            }
        }
    }

    fun cleanLater() {
        later.tryEmit(Unit)
    }

    fun cleanNow() {
        scope.launch { clean() }
    }

    private suspend fun clean() = turn.withLock {
        if (google.find(GoogleAccess.DRIVE) != null) attempt { remove() }
    }

    private suspend fun remove() = coroutineScope {
        val photos = messages.spentPhotos().filter { it.id !in reported }
        val removed = photos.map { async { it.id.takeIf { _ -> drive.delete(it.url) } } }.awaitAll().filterNotNull()
        if (removed.isEmpty()) return@coroutineScope
        messages.forgetPhotos(removed)
        reported += removed
    }
}
