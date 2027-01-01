package app.dreamer.data

import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.flow.update
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

enum class MessageBox(internal val key: String) { Open("open"), Requests("requests") }

@Serializable
enum class ConversationState {
    @SerialName("new") New,
    @SerialName("requested") Requested,
    @SerialName("request") Request,
    @SerialName("open") Open,
    @SerialName("closed") Closed,
}

@Serializable
data class Partner(
    val handle: String,
    val name: String,
    val bio: String = "",
    @SerialName("avatar_url") val avatarUrl: String = "",
    val follows: Boolean = false,
    val followedBy: Boolean = false,
    val blocked: Boolean = false,
) {
    val isFriend get() = follows && followedBy
    val hasPage get() = !handle.startsWith("~")
    val person get() = Person(handle, name, bio, avatarUrl)
}

@Serializable
data class Conversation(
    val person: Partner,
    val state: ConversationState,
    val last: Message? = null,
    override val unread: Int,
    override val readUpTo: String? = null,
    @SerialName("updated_at") val updatedAt: String = "",
) : Dated, Meeting {
    override val key get() = person.handle
    override val time get() = updatedAt

    val canAttach
        get() = when (state) {
            ConversationState.Open, ConversationState.Request -> true
            ConversationState.New -> person.isFriend
            else -> false
        }
}

@Serializable
data class Unread(val open: Int = 0, val requests: Int = 0, val matches: Int = 0) {
    val total get() = open + requests + matches
}

@Serializable
data class SpentPhoto(val id: String, val url: String)

@Serializable
private data class MessageInput(
    val handle: String,
    val clientId: String,
    val text: String,
    val attachment: NewAttachment? = null,
)

@Serializable
private data class OnceConfig(val viewOnce: Boolean = false)

@Singleton
class MessageRepository @Inject internal constructor(
    private val api: Api,
    signals: Signals,
    account: AccountRepository,
    scope: CoroutineScope,
) {
    private val revision = MutableStateFlow(0)

    internal val changes: Flow<Signal> = merge(revision.map { Signal() }, signals.changes)

    val boxes = MessageBox.entries.associateWith { box ->
        LiveList<Conversation> { cursor -> api.call("messages/conversations", api.argument(box.key), api.argument(cursor)) }
    }

    init {
        account.onChange(scope) { boxes.values.forEach { it.clear() } }
    }

    suspend fun watch(box: MessageBox) = changes.filter { it.type != READ }.collect { boxes.getValue(box).refresh() }

    fun unread(): Flow<Loaded<Unread>> = changes.filter { it.type != READ }.load { api.call("messages/unread") }

    internal fun channel(handle: String) = object : Channel<Conversation> {
        override suspend fun open(): Conversation = api.call("messages/open", api.argument(handle))

        override suspend fun page(cursor: String?): Page<Message> =
            api.call("messages/list", api.argument(handle), api.argument(cursor))

        override suspend fun send(clientId: String, text: String, attachment: NewAttachment?): Message =
            change { api.call("messages/send", api.argument(MessageInput(handle, clientId, text, attachment))) }

        override suspend fun read(messageId: String) =
            change { api.run("messages/read", api.argument(handle), api.argument(messageId)) }
    }

    suspend fun accept(handle: String): Conversation = change { api.call("messages/accept", api.argument(handle)) }

    suspend fun decline(handle: String) = change { api.run("messages/decline", api.argument(handle)) }

    suspend fun clear(handle: String) = change { api.run("messages/clear", api.argument(handle)) }

    suspend fun unsend(id: String) = change { api.run("messages/unsend", api.argument(id)) }

    suspend fun spentPhotos(): List<SpentPhoto> = api.call("messages/spentPhotos")

    suspend fun forgetPhotos(ids: List<String>) = api.run("messages/forgetPhotos", api.argument(ids))

    suspend fun takesOnce() = api.get<OnceConfig>("config").viewOnce

    fun refresh() = revision.update { it + 1 }

    private suspend fun <T> change(work: suspend () -> T): T = work().also { refresh() }
}
