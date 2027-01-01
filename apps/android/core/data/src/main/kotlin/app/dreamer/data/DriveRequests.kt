package app.dreamer.data

import java.io.File
import java.io.IOException
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.time.Duration.Companion.minutes
import kotlin.time.toJavaDuration
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.coroutines.executeAsync
import okio.BufferedSink
import okio.source

internal const val DRIVE_FILES = "https://www.googleapis.com/drive/v3/files"
private const val CHUNK = 65_536L

internal class DriveAnswer(val text: String, val location: String?)

internal class FileBody(private val file: File, private val type: String, private val onProgress: (Float) -> Unit) : RequestBody() {
    override fun contentType() = type.toMediaType()

    override fun contentLength() = file.length()

    override fun writeTo(sink: BufferedSink) = file.source().use { source ->
        val total = contentLength().coerceAtLeast(1)
        var sent = 0L
        while (true) {
            val read = source.read(sink.buffer, CHUNK)
            if (read < 0) break
            sink.emitCompleteSegments()
            sent += read
            onProgress(sent.toFloat() / total)
        }
    }
}

@Singleton
internal class DriveRequests @Inject constructor(client: OkHttpClient, private val google: GoogleAccess, val json: Json) {
    private val client = client.newBuilder().readTimeout(2.minutes.toJavaDuration()).build()

    suspend inline fun <reified T> read(url: String): T = json.decodeFromString(send("GET", url).text)

    suspend fun send(method: String, url: String, body: JsonObject, headers: Map<String, String> = emptyMap()) =
        send(method, url, body.toString().toRequestBody("application/json".toMediaType()), headers)

    suspend fun send(method: String, url: String, body: RequestBody? = null, headers: Map<String, String> = emptyMap()): DriveAnswer {
        val token = google.require(GoogleAccess.DRIVE)
        val request = Request.Builder().url(url).method(method, body).header("Authorization", "Bearer $token")
        headers.forEach(request::header)
        try {
            client.newCall(request.build()).executeAsync().use {
                if (!it.isSuccessful) throw refusal(it.code, token)
                return DriveAnswer(withContext(Dispatchers.IO) { it.body.string() }, it.header("Location"))
            }
        } catch (error: ApiException) {
            throw error
        } catch (_: IOException) {
            throw noticeOf("無法連線到 Google Drive，請檢查網路後重試")
        }
    }

    private fun refusal(status: Int, token: String): ApiException {
        if (status == 401) {
            google.forget(token)
            return accessRequired()
        }
        val message = if (status == 403) "Google Drive 拒絕了這次存取，請確認空間是否足夠" else "Google Drive 暫時無法使用，請稍後再試"
        return noticeOf(message, status)
    }
}
