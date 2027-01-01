package app.dreamer.data

import java.time.Duration
import java.time.Instant
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.flow.update
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

@Serializable
private data class MatchMessageInput(val code: String, val clientId: String, val text: String)

private const val SHORTEST_WAIT = 60_000L

@Singleton
class MatchRepository @Inject internal constructor(
    private val api: Api,
    private val messages: MessageRepository,
    signals: Signals,
    account: AccountRepository,
    scope: CoroutineScope,
) {
    private val revision = MutableStateFlow(0)
    private val own = MutableStateFlow<Loaded<MatchProfile?>>(Loaded.Waiting)
    private val today = MutableStateFlow<Loaded<MatchDay>>(Loaded.Waiting)

    internal val changes: Flow<Signal> = merge(revision.map { Signal() }, signals.changes)

    private val news = changes.filter { it.type.isEmpty() || it.code != null }

    val profile = own.asStateFlow()
    val day = today.asStateFlow()
    val chats = LiveList<MatchChat> { cursor -> api.call("matching/chats", api.argument(cursor)) }

    init {
        account.onChange(scope) {
            own.value = Loaded.Waiting
            today.value = Loaded.Waiting
            chats.clear()
        }
    }

    suspend fun watchProfile() = news.collectLatest { own.settle(attempt { api.call<MatchProfile?>("matching/profile") }) }

    suspend fun watchDay() = news.collectLatest {
        while (true) {
            today.settle(attempt { api.call<MatchDay>("matching/today") })
            val nextAt = (today.value as? Loaded.Ready)?.value?.nextAt ?: return@collectLatest
            delay(Duration.between(Instant.now(), Instant.parse(nextAt)).toMillis().plus(1_000).coerceAtLeast(SHORTEST_WAIT))
        }
    }

    suspend fun watchChats() = news.collect { chats.refresh() }

    internal fun channel(code: String) = object : Channel<MatchChat> {
        override suspend fun open(): MatchChat = api.call("matching/chat", api.argument(code))

        override suspend fun page(cursor: String?): Page<Message> =
            api.call("matching/messages", api.argument(code), api.argument(cursor))

        override suspend fun send(clientId: String, text: String, attachment: NewAttachment?): Message =
            change { api.call("matching/send", api.argument(MatchMessageInput(code, clientId, text))) }

        override suspend fun read(messageId: String) =
            change { api.run("matching/read", api.argument(code), api.argument(messageId)) }
    }

    suspend fun join(profile: MatchProfile) = change {
        val input = buildJsonObject {
            put("gender", api.argument(profile.gender))
            put("birthYear", profile.birthYear)
            put("region", profile.region)
            put("friends", profile.friends?.let { api.argument(it) } ?: JsonNull)
            put("romance", profile.romance?.let { api.argument(it) } ?: JsonNull)
            put("wantedRegions", JsonArray(profile.wantedRegions.map(::JsonPrimitive)))
            put("minAge", profile.minAge)
            put("maxAge", profile.maxAge?.let(::JsonPrimitive) ?: JsonNull)
        }
        own.value = Loaded.Ready(api.call<MatchProfile>("matching/join", input))
        today.value = Loaded.Waiting
    }

    suspend fun leave() = change {
        api.run("matching/leave")
        own.value = Loaded.Ready(null)
        today.value = Loaded.Waiting
    }

    suspend fun invite(code: String): MatchChat? = change {
        val chat: MatchChat? = api.call("matching/invite", api.argument(code))
        edit { if (chat == null) it.invited(code) else it.without(code) }
        chat
    }

    suspend fun skip(code: String) = change {
        api.run("matching/skip", api.argument(code))
        edit { it.without(code) }
    }

    suspend fun accept(code: String): MatchChat = change {
        api.call<MatchChat>("matching/accept", api.argument(code)).also { edit { day -> day.without(code) } }
    }

    suspend fun decline(code: String) = change {
        api.run("matching/decline", api.argument(code))
        edit { it.without(code) }
    }

    suspend fun close(code: String) = change { api.run("matching/close", api.argument(code)) }

    suspend fun block(code: String) = change { api.run("matching/block", api.argument(code)) }

    suspend fun reveal(code: String, wants: Boolean): MatchChat =
        change { api.call("matching/setReveal", api.argument(code), api.argument(wants)) }

    suspend fun report(code: String, messageId: String?, reason: String, note: String) {
        val input = buildJsonObject {
            put("code", code)
            put("messageId", messageId)
            put("reason", reason)
            put("note", note)
        }
        api.run("matching/report", input)
    }

    fun refresh() {
        revision.update { it + 1 }
        messages.refresh()
    }

    private fun edit(change: (MatchDay) -> MatchDay) =
        today.update { if (it is Loaded.Ready) Loaded.Ready(change(it.value)) else it }

    private suspend fun <T> change(work: suspend () -> T): T = work().also { refresh() }
}

private fun <T> MutableStateFlow<Loaded<T>>.settle(result: Loaded<T>) {
    if (result is Loaded.Ready || value !is Loaded.Ready) value = result
}
