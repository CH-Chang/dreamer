package app.dreamer.data

import java.io.IOException
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.random.Random
import kotlin.time.Duration.Companion.seconds
import kotlin.time.toJavaDuration
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import okhttp3.Dispatcher
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.coroutines.executeAsync

@Serializable
internal data class DriveAccount(
    val displayName: String = "",
    val emailAddress: String? = null,
    val photoLink: String? = null,
    val permissionId: String,
)

@Serializable
private data class About(val user: DriveAccount)

private class GoogleFailure(val status: Int) : IOException("Google answered with $status")

private const val UNAUTHORIZED = 401
private const val FORBIDDEN = 403
private const val NOT_FOUND = 404
private const val MAX_RETRIES = 3
internal const val DRIVE_UNAVAILABLE = "Google Drive 暫時無法使用，請稍後再試"
private val passing = setOf(429, 500, 502, 503, 504)
private val timeout = 30.seconds
private val accountAddress = "https://www.googleapis.com/drive/v3/about?fields=user".toHttpUrl()
private val jsonType = "application/json".toMediaType()

@Singleton
internal class DriveClient @Inject constructor(
    client: OkHttpClient,
    private val google: GoogleAccess,
    private val connections: ConnectionStore,
    private val json: Json,
) : GoogleRequest {
    private val client = client.newBuilder().dispatcher(Dispatcher()).callTimeout(timeout.toJavaDuration()).build()
    @Volatile private var owner: DriveAccount? = null
    @Volatile private var checked = ""

    suspend fun account(): DriveAccount = owner ?: explained {
        token(null)
        checkNotNull(owner)
    }

    fun forgetAccount() {
        owner = null
        checked = ""
    }

    override suspend fun send(url: HttpUrl, body: JsonObject?) = explained { ask(url, body, ::token) }

    suspend fun hasFile(source: String): Boolean = try {
        ask("$DRIVE_FILES/${source.substringAfter("://")}?fields=id".toHttpUrl(), null, google::driveToken)
        true
    } catch (error: GoogleFailure) {
        if (error.status != NOT_FOUND) throw noticeOf(DRIVE_UNAVAILABLE, error.status)
        false
    }

    private suspend fun token(rejected: String?): String {
        val token = google.driveToken(rejected)
        if (token == checked) return token
        val user = json.decodeFromString<About>(ask(accountAddress, null, google::driveToken)).user
        val known = owner ?: user.also { owner = it }
        if (user.permissionId != known.permissionId) {
            google.forget(token)
            connections.report(DriveProblem.Access)
            throw noticeOf("請改用 ${known.emailAddress ?: known.displayName} 連接 Google Drive")
        }
        return google.driveToken().also { checked = it }
    }

    private suspend fun ask(url: HttpUrl, body: JsonObject?, tokenFor: suspend (String?) -> String): String {
        var token = tokenFor(null)
        var hasRenewed = false
        var retries = 0
        while (true) {
            val (status, text) = answer(url, body, token)
            when {
                status in 200..299 -> return text
                status == UNAUTHORIZED && !hasRenewed -> {
                    hasRenewed = true
                    token = tokenFor(token)
                }
                retries < MAX_RETRIES && isPassing(status, text) ->
                    delay((1 shl retries++).seconds + Random.nextDouble().seconds)
                else -> throw GoogleFailure(status)
            }
        }
    }

    private suspend fun answer(url: HttpUrl, body: JsonObject?, token: String): Pair<Int, String> {
        val request = Request.Builder().url(url).header("Authorization", "Bearer $token")
        if (body != null) request.post(body.toString().toByteArray().toRequestBody(jsonType))
        return client.newCall(request.build()).executeAsync().use {
            it.code to withContext(Dispatchers.IO) { it.body.string() }
        }
    }

    private fun isPassing(status: Int, text: String) =
        status in passing || status == FORBIDDEN && text.contains("rateLimitExceeded", ignoreCase = true)

    private suspend fun <T> explained(work: suspend () -> T): T = try {
        work()
    } catch (error: ApiException) {
        throw error
    } catch (error: GoogleFailure) {
        throw explain(error.status)
    } catch (_: IOException) {
        throw noticeOf("無法連線到 Google，請檢查網路後重試")
    }

    private fun explain(status: Int): ApiException = when (status) {
        UNAUTHORIZED -> accessRequired().also { connections.report(DriveProblem.Access) }
        NOT_FOUND -> noticeOf("找不到試算表「夢貘日記」，它可能已被刪除", status)
            .also { connections.report(DriveProblem.Missing) }
        FORBIDDEN -> noticeOf("Google 拒絕了這次存取，請確認雲端硬碟的權限與空間", status)
        else -> noticeOf("Google 試算表暫時無法使用，請稍後再試", status)
    }
}
