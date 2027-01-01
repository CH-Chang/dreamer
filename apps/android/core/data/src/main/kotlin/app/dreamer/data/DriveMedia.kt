package app.dreamer.data

import dagger.Lazy
import java.io.IOException
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody

@Serializable
private data class Preview(val mimeType: String = "", val thumbnailLink: String? = null)

private const val MEDIA = "media"
private const val DRIVE_HOST = "www.googleapis.com"
private const val NOT_FOUND = 404
private const val UNAUTHORIZED = 401
private val thumbnailSize = Regex("=s\\d+$")
private val jsonType = "application/json".toMediaType()

internal fun mediaAddress(id: String, isThumbnail: Boolean) =
    "$DRIVE_FILES/$id?alt=$MEDIA${if (isThumbnail) "&size=thumb" else ""}"

@Singleton
internal class DriveMedia @Inject constructor(
    private val google: GoogleAccess,
    private val session: Lazy<DriveSession>,
    private val json: Json,
) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val request = chain.request()
        val isMedia = request.url.host == DRIVE_HOST && request.url.queryParameter("alt") == MEDIA
        return if (isMedia && request.header("Authorization") == null) read(chain, request) else chain.proceed(request)
    }

    private fun read(chain: Interceptor.Chain, request: Request): Response {
        if (request.url.queryParameter("size") != null) preview(chain, request)?.let { return it }
        val response = ask(chain, request, "alt=$MEDIA")
        if (response.isSuccessful) return response
        response.close()
        val isGone = response.code == NOT_FOUND && ask(chain, request, "fields=id").use { it.code == NOT_FOUND }
        if (!isGone) return refused(request, Refusal(DRIVE_UNAVAILABLE), response.code)
        runBlocking { session.get().markLost("drive://${request.url.pathSegments.last()}") }
        return refused(request, Refusal("在你的 Google Drive 找不到這個檔案", "gone"))
    }

    private fun preview(chain: Interceptor.Chain, request: Request): Response? {
        val text = ask(chain, request, "fields=mimeType,thumbnailLink").use {
            if (it.isSuccessful) it.body.string() else return null
        }
        val (type, link) = json.decodeFromString<Preview>(text)
        val picture = link?.let { fetch(chain, it.replace(thumbnailSize, "=s640")) }
        return picture ?: if (type.startsWith("video/")) refused(request, Refusal("這部影片還沒有預覽圖")) else null
    }

    private fun fetch(chain: Interceptor.Chain, address: String): Response? = try {
        chain.proceed(Request.Builder().url(address).build()).let {
            if (it.isSuccessful) it else {
                it.close()
                null
            }
        }
    } catch (_: IOException) {
        null
    }

    private fun ask(chain: Interceptor.Chain, request: Request, query: String): Response {
        val address = "$DRIVE_FILES/${request.url.pathSegments.last()}?$query"
        val send = { token: String ->
            chain.proceed(request.newBuilder().url(address).header("Authorization", "Bearer $token").build())
        }
        val token = runBlocking { google.driveToken() }
        val response = send(token)
        if (response.code != UNAUTHORIZED) return response
        response.close()
        return send(runBlocking { google.driveToken(token) })
    }

    private fun refused(request: Request, refusal: Refusal, status: Int = NOT_FOUND) = Response.Builder()
        .request(request)
        .protocol(Protocol.HTTP_1_1)
        .code(status)
        .message("Refused")
        .body(json.encodeToString(refusal).toResponseBody(jsonType))
        .build()
}
