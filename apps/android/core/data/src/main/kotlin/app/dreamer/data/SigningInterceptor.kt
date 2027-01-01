package app.dreamer.data

import java.time.Instant
import java.time.temporal.ChronoUnit
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import okhttp3.Interceptor
import okhttp3.Request
import okhttp3.Response
import okio.Buffer

private const val LONGEST_REFUSAL = 16_384L

@Singleton
internal class SigningInterceptor @Inject constructor(
    private val sessions: SessionStore,
    private val keys: SigningKeys,
    private val connections: ConnectionStore,
    private val json: Json,
) : Interceptor {
    @Volatile private var clockOffset = 0L

    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        if (!request.isForServer() || request.header("Authorization") != null) return chain.proceed(request)
        val session = runBlocking { sessions.current() } ?: return chain.proceed(request)

        val response = chain.proceed(request.signedBy(session))
        if (response.code != 401 && response.code != 403) return response

        val refusal = json.refusalOf(response.peekBody(LONGEST_REFUSAL).string())
        if (refusal.serverTime != null) {
            clockOffset = refusal.serverTime - System.currentTimeMillis()
            response.close()
            return chain.proceed(request.signedBy(session))
        }
        if (response.code == 401 && refusal.reason == null) runBlocking { sessions.close(session.token, isExpired = true) }
        return response
    }

    private fun Request.isForServer(): Boolean {
        if (connections.isDrive) return false
        val server = connections.server
        return url.scheme == server.scheme && url.host == server.host && url.port == server.port
    }

    private fun Request.signedBy(session: Session): Request {
        val key = keys.find(session.keyAlias) ?: return this
        val date = Instant.ofEpochMilli(System.currentTimeMillis() + clockOffset).truncatedTo(ChronoUnit.MILLIS).toString()
        val nonce = UUID.randomUUID().toString()
        val path = url.encodedPath + url.encodedQuery?.let { "?$it" }.orEmpty()
        val content = Buffer().also { body?.writeTo(it) }.readByteArray()
        return newBuilder()
            .header("Authorization", "Bearer ${session.token}")
            .header("X-Date", date)
            .header("X-Nonce", nonce)
            .header("X-Signature", signatureOf(key, canonicalRequest(method, path, date, nonce, content)))
            .build()
    }
}
