package app.dreamer.data

import javax.inject.Inject
import javax.inject.Singleton
import kotlin.time.Duration.Companion.minutes
import kotlin.time.TimeMark
import kotlin.time.TimeSource
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.channels.Channel as Queue
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.receiveAsFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

sealed interface GoogleWish {
    class Authorize(
        val scopes: List<String>,
        val asksAccount: Boolean,
        val token: CompletableDeferred<String>,
        val isSilent: Boolean = false,
    ) : GoogleWish

    class Forget(val token: String) : GoogleWish
}

private data class Grant(val scopes: List<String>, val token: String, val end: TimeMark)

private val tokenLifetime = 50.minutes

@Singleton
class GoogleAccess @Inject internal constructor(
    private val sessions: SessionStore,
    private val connections: ConnectionStore,
    scope: CoroutineScope,
) {
    private val renewal = Mutex()
    private val grants = MutableStateFlow(emptyList<Grant>())
    private val queue = Queue<GoogleWish>(Queue.UNLIMITED)

    val wishes = queue.receiveAsFlow()

    val hasDrive = grants.map { find(DRIVE) != null }.distinctUntilChanged()

    init {
        scope.launch {
            var former: String? = null
            sessions.session.map { it?.user?.id }.distinctUntilChanged().collect {
                if (former != null) grants.value = emptyList()
                former = it
            }
        }
    }

    fun find(scope: String) = grants.value.find { scope in it.scopes && it.end.hasNotPassedNow() }?.token

    fun require(scope: String) = find(scope) ?: throw accessRequired()

    suspend fun authorize(vararg scopes: String) {
        val missing = scopes.filter { find(it) == null }
        if (missing.isEmpty()) return
        request(missing, asksAccount = sessions.current()?.hasGoogleAccount != true)
        sessions.rememberGoogle()
    }

    internal suspend fun driveToken(rejected: String? = null): String = renewal.withLock {
        val token = find(DRIVE)
        if (token != null && token != rejected) return@withLock token
        if (token != null) forget(token)
        try {
            request(listOf(DRIVE), asksAccount = false, isSilent = true)
        } catch (error: ApiException) {
            if (!error.needsGoogleAccess) throw noticeOf("無法連線到 Google，請檢查網路後重試")
            connections.report(DriveProblem.Access)
            throw error
        }
    }

    private suspend fun request(scopes: List<String>, asksAccount: Boolean, isSilent: Boolean = false): String {
        val token = CompletableDeferred<String>()
        queue.send(GoogleWish.Authorize(scopes, asksAccount, token, isSilent))
        val grant = Grant(scopes, token.await(), TimeSource.Monotonic.markNow() + tokenLifetime)
        grants.update { it + grant }
        if (DRIVE in scopes) connections.report(null)
        return grant.token
    }

    fun forget(token: String) {
        grants.update { all -> all.filter { it.token != token } }
        queue.trySend(GoogleWish.Forget(token))
    }

    companion object {
        const val DRIVE = "https://www.googleapis.com/auth/drive.file"
        const val VERTEX = "https://www.googleapis.com/auth/cloud-platform"
    }
}
