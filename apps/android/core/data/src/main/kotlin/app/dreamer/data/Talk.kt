package app.dreamer.data

import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

private val pollEvery = 5.seconds

class Talk<T : Meeting> internal constructor(
    val key: String,
    private val channel: Channel<T>,
    private val changes: Flow<Signal>,
    private val isLive: StateFlow<Boolean>,
) {
    private val other = MutableStateFlow<T?>(null)
    private val problem = MutableStateFlow<String?>(null)
    @Volatile private var lastRead: String? = null

    val meeting = other.asStateFlow()
    val notice = problem.asStateFlow()
    val messages = LiveList(channel::page)

    suspend fun watch() = coroutineScope {
        launch {
            while (true) {
                delay(pollEvery)
                if (!isLive.value) refresh()
            }
        }
        changes.collect { if (it.concerns(key)) refresh(isWhole = it.type == UNSEND) }
    }

    suspend fun refresh(isWhole: Boolean = false) = coroutineScope {
        launch { messages.refresh(isWhole) }
        when (val result = attempt(channel::open)) {
            is Loaded.Ready -> {
                other.value = result.value
                problem.value = null
            }
            is Loaded.Failed -> problem.value = result.notice
            Loaded.Waiting -> Unit
        }
    }

    suspend fun send(clientId: String, text: String, attachment: NewAttachment?) {
        val message = channel.send(clientId, text, attachment)
        messages.change { it.with(message) }
    }

    suspend fun markRead() {
        val latest = messages.state.value.items.firstOrNull { !it.isMine }?.id ?: return
        if ((other.value?.unread ?: 0) == 0 || lastRead == latest) return
        lastRead = latest
        if (attempt { channel.read(latest) } is Loaded.Failed) lastRead = null
    }

    suspend fun holds(clientId: String): Boolean? =
        (attempt { channel.page(null) } as? Loaded.Ready)?.value?.items?.any { it.clientId == clientId }

    fun show(meeting: T) {
        other.value = meeting
    }

    internal fun clear() {
        other.value = null
        problem.value = null
        lastRead = null
        messages.clear()
    }
}
