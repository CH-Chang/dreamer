package app.dreamer.data

import java.io.IOException
import javax.inject.Inject
import kotlin.time.Duration.Companion.seconds
import kotlin.time.toJavaDuration
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import okhttp3.HttpUrl
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.coroutines.executeAsync

private val scheme = Regex("^([a-z][a-z\\d+.-]*)://", RegexOption.IGNORE_CASE)
private val localAddress = Regex("^(localhost|127\\.0\\.0\\.1|\\[::1])([:/]|$)", RegexOption.IGNORE_CASE)
private val localHosts = setOf("localhost", "127.0.0.1", "::1")
private val webSchemes = setOf(null, "http", "https")
private val timeout = 10.seconds

private fun insecure() = noticeOf("為了保護你的夢，只能連線到 https 網址")

internal fun serverOf(input: String): HttpUrl {
    val text = input.trim()
    val given = scheme.find(text)?.groupValues?.get(1)?.lowercase()
    if (given !in webSchemes) throw insecure()
    val address = if (given != null) text else "${if (localAddress.containsMatchIn(text)) "http" else "https"}://$text"
    val url = address.toHttpUrlOrNull()?.takeIf { it.username.isEmpty() && it.password.isEmpty() }
        ?: throw noticeOf("網址格式不正確")
    if (!url.isHttps && url.host !in localHosts) throw insecure()
    return url.newBuilder().encodedPath("/").query(null).fragment(null).build()
}

private fun JsonObject?.hasText(field: String) = (this?.get(field) as? JsonPrimitive)?.isString == true

class ServerFinder @Inject internal constructor(client: OkHttpClient, private val json: Json) {
    private val client = client.newBuilder().callTimeout(timeout.toJavaDuration()).build()

    suspend fun find(input: String): String = coroutineScope {
        val server = serverOf(input)
        val health = async { read(server, "health") }
        val config = async { read(server, "config") }
        val isHealthy = health.await()?.get("ok") == JsonPrimitive(true)
        val settings = config.await()
        if (!isHealthy || !settings.hasText("googleClientId") || !settings.hasText("mediaReader")) {
            throw noticeOf("這個網址不是夢貘伺服器")
        }
        server.toString()
    }

    private suspend fun read(server: HttpUrl, path: String): JsonObject? {
        val request = Request.Builder().url(server.newBuilder().addPathSegments("api/$path").build()).build()
        val text = try {
            client.newCall(request).executeAsync().use {
                if (it.isSuccessful) withContext(Dispatchers.IO) { it.body.string() } else null
            }
        } catch (_: IOException) {
            throw noticeOf("連不到伺服器，請檢查網址與網路，並確認伺服器允許這個網站連線")
        }
        return text?.let { runCatching { json.parseToJsonElement(it) }.getOrNull() } as? JsonObject
    }
}
