package app.dreamer.data

import java.io.File
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.minutes
import kotlin.time.toJavaDuration
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.coroutines.executeAsync

@Serializable
private data class ArtworkInput(
    val dreamId: String,
    val kind: ArtworkKind,
    val mode: AiMode,
    val withCharacter: Boolean,
    val withKey: Boolean,
)

@Serializable
data class Usage(
    val daily: Int,
    val monthly: Int,
    @SerialName("daily_limit") val dailyLimit: Int,
    @SerialName("monthly_limit") val monthlyLimit: Int,
) {
    val isSpent get() = daily >= dailyLimit || monthly >= monthlyLimit
}

internal const val CLAIMED = "claimed"
private val settling = 300.milliseconds
private val drawingTimeout = 6.minutes

val Artwork.isWaitingForVideo
    get() = kind == ArtworkKind.Video && status == ArtworkStatus.Generating && operation.isNotEmpty() && operation != CLAIMED

@Singleton
class ArtworkRepository @Inject internal constructor(
    private val api: Api,
    private val dreams: DreamRepository,
    private val connections: ConnectionStore,
    client: OkHttpClient,
    media: MediaFiles,
    scope: CoroutineScope,
) {
    private val revision = MutableStateFlow(0)
    private val client = client.newBuilder().readTimeout(drawingTimeout.toJavaDuration()).build()

    init {
        scope.launch {
            media.gone.collectLatest {
                delay(settling)
                refresh()
                dreams.refresh()
            }
        }
    }

    fun on(dreamId: String): Flow<Loaded<List<Artwork>>> = revision.load { list(dreamId) }

    fun mine(): Flow<Loaded<List<Artwork>>> = revision.load { api.call("artworks/listMine") }

    fun usage(kind: ArtworkKind): Flow<Loaded<Usage>> = revision.load { api.call("artworks/usage", api.argument(kind)) }

    suspend fun restore(id: String) = change { api.run("artworks/restore", api.argument(id)) }

    suspend fun delete(id: String) = change { api.run("artworks/delete", api.argument(id)) }

    fun refresh() = revision.update { it + 1 }

    internal suspend fun find(artwork: Artwork) = list(artwork.dreamId).find { it.id == artwork.id }

    internal suspend fun begin(dreamId: String, kind: ArtworkKind, mode: AiMode, withKey: Boolean): Artwork = change {
        api.call("artworks/begin", api.argument(ArtworkInput(dreamId, kind, mode, withCharacter = false, withKey)))
    }

    internal suspend fun finish(id: String, source: String): Artwork = change {
        api.call("artworks/finish", api.argument(id), api.argument(source))
    }

    internal suspend fun fail(id: String) = change { api.run("artworks/fail", api.argument(id)) }

    internal suspend fun setOperation(id: String, operation: String) = change {
        api.run("artworks/setOperation", api.argument(id), api.argument(operation))
    }

    internal suspend fun make(id: String) = ask("ai/artworks/$id")

    internal suspend fun check(id: String) = ask("ai/artworks/$id/check")

    private suspend fun list(dreamId: String): List<Artwork> = api.call("artworks/list", api.argument(dreamId))

    private suspend fun ask(path: String): JsonElement {
        val url = connections.server.newBuilder().addPathSegments("api/$path").build()
        val request = Request.Builder().url(url).post(ByteArray(0).toRequestBody()).build()
        return client.newCall(request).executeAsync().use { response ->
            val text = withContext(Dispatchers.IO) { response.body.string() }
            if (!response.isSuccessful) throw ApiException(response.code, api.json.refusalOf(text))
            withContext(Dispatchers.Default) { api.json.parseToJsonElement(text.ifEmpty { "{}" }) }
        }
    }

    private suspend fun <T> change(work: suspend () -> T): T = work().also { refresh() }
}

internal fun Media.save(folder: File, name: String): File {
    folder.mkdirs()
    return File(folder, "$name.${extensionOf(mimeType)}").apply { writeBytes(bytes) }
}
