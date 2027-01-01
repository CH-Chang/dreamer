package app.dreamer.data

import javax.inject.Inject
import javax.inject.Singleton
import kotlin.random.Random
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlin.time.toJavaDuration
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.distinctUntilChangedBy
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.shareIn
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonObject
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener

internal const val FOLLOW = "follow"
internal const val READ = "read"
internal const val UNSEND = "unsend"

@Serializable
internal data class Signal(val type: String = "", val handle: String? = null, val code: String? = null) {
    fun concerns(key: String) = type.isEmpty() || key == (code?.let(::matchKey) ?: handle)
}

internal fun matchKey(code: String) = "match:$code"

@Serializable
private data class Ticket(val ticket: String? = null)

private val pollEvery = 1.minutes
private val pingEvery = 30.seconds
private val firstPause = 1.seconds
private val longestPause = 1.minutes
private val hiddenFor = 5.minutes

@Singleton
@OptIn(ExperimentalCoroutinesApi::class)
internal class Signals @Inject constructor(
    private val api: Api,
    private val connections: ConnectionStore,
    private val connectivity: Connectivity,
    client: OkHttpClient,
    account: AccountRepository,
    scope: CoroutineScope,
) {
    private val sockets = client.newBuilder().pingInterval(pingEvery.toJavaDuration()).build()
    private val live = MutableStateFlow(false)

    val isLive = live.asStateFlow()

    val changes: SharedFlow<Signal> = account.user.distinctUntilChangedBy { it?.id }
        .flatMapLatest { if (it == null || connections.isDrive) emptyFlow() else listen() }
        .shareIn(scope, SharingStarted.WhileSubscribed(hiddenFor.inWholeMilliseconds))

    private fun listen(): Flow<Signal> = flow {
        var attempts = 0
        while (true) {
            val answer = attempt { api.post<JsonObject, Ticket>("realtime", JsonObject(emptyMap())) }
            val ticket = (answer as? Loaded.Ready)?.value?.ticket
            if (ticket != null) signals(ticket).collect {
                attempts = 0
                emit(it)
            }
            if (answer is Loaded.Ready && ticket == null) delay(pollEvery) else {
                val longest = minOf(longestPause, firstPause * (1 shl attempts.coerceAtMost(6)))
                attempts++
                val isRestored = withTimeoutOrNull(longest * Random.nextDouble(0.5, 1.0)) { connectivity.restored.first() } != null
                if (isRestored) attempts = 0
            }
            emit(Signal())
        }
    }

    private fun signals(ticket: String) = callbackFlow {
        val server = connections.server
        val address = server.newBuilder().addPathSegments("api/realtime").addQueryParameter("ticket", ticket).build()
        val request = Request.Builder().url(address).header("Origin", server.origin).build()
        val socket = sockets.newWebSocket(request, object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) {
                live.value = true
                trySend(Signal())
            }

            override fun onMessage(webSocket: WebSocket, text: String) {
                if (text.startsWith("{")) trySend(api.json.decodeFromString<Signal>(text))
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
                close()
            }

            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                close()
            }
        })
        awaitClose {
            live.value = false
            socket.cancel()
        }
    }
}
