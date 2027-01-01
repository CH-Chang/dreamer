package app.dreamer.messages

import app.dreamer.data.AccountRepository
import app.dreamer.data.Drive
import app.dreamer.data.Loaded
import app.dreamer.data.MediaFiles
import app.dreamer.data.MessageRepository
import app.dreamer.data.NewAttachment
import app.dreamer.data.Subfolder
import app.dreamer.data.Talk
import app.dreamer.data.attempt
import app.dreamer.data.noticeOf
import app.dreamer.data.onChange
import java.io.File
import java.time.Instant
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

internal enum class Phase { Uploading, Sending, Failed }

internal data class Outgoing(
    val clientId: String,
    val talk: Talk<*>,
    val text: String,
    val file: PreparedFile?,
    val phase: Phase = Phase.Sending,
    val percent: Int = 0,
    val error: String? = null,
    val createdAt: String = Instant.now().toString(),
)

@Singleton
internal class Outbox @Inject constructor(
    private val drive: Drive,
    private val media: MediaFiles,
    private val messages: MessageRepository,
    private val account: AccountRepository,
    private val scope: CoroutineScope,
) {
    private val waiting = MutableStateFlow(emptyList<Outgoing>())
    private val jobs = ConcurrentHashMap<String, Job>()
    private val uploaded = ConcurrentHashMap<String, String>()
    private val turns = ConcurrentHashMap<String, Mutex>()
    private val local = ConcurrentHashMap<String, File>()

    val items = waiting.asStateFlow()

    init {
        account.onChange(scope) {
            jobs.values.forEach(Job::cancel)
            waiting.value.forEach { drop(it.clientId) }
            local.values.forEach(File::delete)
            local.clear()
            turns.clear()
        }
    }

    fun localOf(source: String): File? = local[source]

    fun send(talk: Talk<*>, text: String, file: PreparedFile?) {
        val item = Outgoing(UUID.randomUUID().toString(), talk, text, file)
        waiting.update { it + item }
        perform(item)
    }

    fun retry(clientId: String) {
        find(clientId)?.takeIf { it.phase == Phase.Failed }?.let(::perform)
    }

    fun cancel(clientId: String) {
        jobs[clientId]?.cancel()
        val source = uploaded[clientId]
        drop(clientId)
        if (source != null) scope.launch { attempt { drive.delete(source) } }
    }

    fun discard(clientId: String) {
        val item = find(clientId) ?: return
        val source = uploaded[clientId]
        drop(clientId)
        if (source != null) scope.launch {
            if (item.talk.holds(clientId) == false) attempt { drive.delete(source) }
        }
    }

    fun moveFailed(from: Talk<*>, to: Talk<*>) = waiting.update { items ->
        items.map {
            val isLeft = it.talk.key == from.key && it.phase == Phase.Failed
            if (isLeft) it.copy(talk = to, error = "還沒送出，請再試一次") else it
        }
    }

    private fun perform(item: Outgoing) {
        val id = item.clientId
        jobs[id] = scope.launch {
            change(id) { it.copy(phase = if (item.file == null) Phase.Sending else Phase.Uploading, percent = 0, error = null) }
            when (val result = attempt { deliver(item) }) {
                is Loaded.Ready -> drop(id)
                is Loaded.Failed -> {
                    change(id) { it.copy(phase = Phase.Failed, error = result.notice) }
                    item.talk.refresh()
                }
                Loaded.Waiting -> Unit
            }
        }
    }

    private suspend fun deliver(item: Outgoing) {
        val attachment = item.file?.let { upload(item.clientId, it) }
        change(item.clientId) { it.copy(phase = Phase.Sending) }
        turns.getOrPut(item.talk.key, ::Mutex).withLock {
            if (item.file?.isOnce == true && !messages.takesOnce()) {
                throw noticeOf("現在還不能傳只能看一次的照片，請稍後再試")
            }
            item.talk.send(item.clientId, item.text, attachment)
        }
    }

    private suspend fun upload(id: String, file: PreparedFile): NewAttachment {
        val source = uploaded[id] ?: drive.upload(
            file = file.file,
            type = file.type,
            name = file.name,
            folder = Subfolder.Message,
            properties = mapOf("dreamerMessage" to account.user.first()?.id.orEmpty()),
            onProgress = { share -> report(id, (share * 100).toInt()) },
        ).also { uploaded[id] = it }
        if (file.isOnce) return NewAttachment(file.kind, source, file.name, file.size, once = true)
        media.remember(source, file.file)
        local[source] = file.file
        return NewAttachment(file.kind, source, file.name, file.size, file.width, file.height, file.seconds)
    }

    private fun report(id: String, percent: Int) {
        if (find(id)?.percent != percent) change(id) { it.copy(percent = percent) }
    }

    private fun find(id: String) = waiting.value.find { it.clientId == id }

    private fun change(id: String, change: (Outgoing) -> Outgoing) =
        waiting.update { items -> items.map { if (it.clientId == id) change(it) else it } }

    private fun drop(id: String) {
        val file = find(id)?.file?.file
        waiting.update { items -> items.filter { it.clientId != id } }
        jobs.remove(id)
        uploaded.remove(id)
        if (file != null && file !in local.values) file.delete()
    }
}
